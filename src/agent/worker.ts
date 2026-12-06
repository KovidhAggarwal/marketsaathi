import { hostname } from "os";
import { randomUUID } from "crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { BUDGETED, JOB_COST_PAISE, budgetLeft, budgetsEnforced, recordUsage } from "@/lib/jobs/budget";
import { claim, complete, fail, reapExpired, pruneFinished, type JobRow, type JobType, type Pool } from "@/lib/jobs/queue";
import { HANDLERS, type JobHandler } from "./jobs";
import { clockTick } from "./clock";

/**
 * A worker process: N concurrent slots per pool, each claiming and running one job at a time.
 *   ai      - agent work (Claude calls): City Scout, wake-ups, daily routines, owner clicks, inbound
 *   media   - sharp/ffmpeg rendering (CPU heavy: give it its own machines at scale)
 *   publish - posting to Meta/Google (rate-limited APIs)
 * One worker per deployment also runs the scheduler clock (singleton via a lease row).
 * Start it with `npm run worker` (separate process) or in-process from `npm run dev`.
 */

export type WorkerOptions = {
  id?: string;
  pools?: Partial<Record<Pool, number>>;
  inProcess?: boolean;
  /** Run the scheduler clock (only one holder at a time across all workers). */
  clock?: boolean;
  pollMs?: number;
  handlers?: Partial<Record<JobType, JobHandler>>;
  log?: (msg: string) => void;
  /** Only take these job types (e.g. a scout-only worker). Default: every type of the pool. */
  types?: JobType[];
  /** Per-job time limit; a stuck job fails (and retries) instead of blocking its slot forever. */
  jobTimeoutMs?: number;
};

export function poolsFromEnv(spec = process.env.WORKER_POOLS): Partial<Record<Pool, number>> {
  // "ai=4,media=1,publish=2"
  const out: Partial<Record<Pool, number>> = {};
  for (const part of (spec || "ai=2,media=1,publish=1").split(",")) {
    const [k, v] = part.split("=").map((x) => x.trim());
    if (k === "ai" || k === "media" || k === "publish") out[k] = Math.max(0, Number(v) || 0);
  }
  return out;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class Worker {
  readonly id: string;
  private pools: Partial<Record<Pool, number>>;
  private stopping = false;
  private loops: Promise<void>[] = [];
  private timers: NodeJS.Timeout[] = [];
  private handlers: Record<JobType, JobHandler>;
  private log: (msg: string) => void;
  jobsDone = 0;
  jobsFailed = 0;

  constructor(private opts: WorkerOptions = {}) {
    this.id = opts.id ?? `${hostname()}-${process.pid}-${randomUUID().slice(0, 6)}`;
    this.pools = opts.pools ?? poolsFromEnv();
    this.handlers = { ...HANDLERS, ...opts.handlers };
    this.log = opts.log ?? ((m) => console.log(`[worker ${this.id}] ${m}`));
  }

  async start() {
    await this.heartbeat();
    for (const [pool, n] of Object.entries(this.pools) as [Pool, number][]) {
      for (let i = 0; i < n; i++) this.loops.push(this.loop(pool));
    }
    const every = (ms: number, fn: () => Promise<unknown>) => {
      const timer = setInterval(() => void fn().catch((e) => this.log(`background task failed: ${e}`)), ms);
      timer.unref?.();
      this.timers.push(timer);
    };
    every(15_000, () => this.heartbeat());
    every(60_000, async () => {
      const n = await reapExpired();
      if (n) this.log(`re-queued ${n} job(s) whose worker disappeared`);
    });
    every(6 * 3_600_000, () => pruneFinished(Number(process.env.JOBS_KEEP_DAYS) || 7));
    if (this.opts.clock !== false) {
      every(30_000, () => clockTick(this.id));
      setTimeout(() => void clockTick(this.id).catch((e) => this.log(`clock failed: ${e}`)), 2_000).unref?.();
    }
    this.log(`started: ${Object.entries(this.pools).map(([p, n]) => `${p}=${n}`).join(", ")}${this.opts.clock !== false ? " + clock" : ""}`);
  }

  async stop() {
    this.stopping = true;
    for (const t of this.timers) clearInterval(t);
    await Promise.all(this.loops);
    await (await db()).execute(sql`DELETE FROM workers WHERE id = ${this.id}`).catch(() => undefined);
  }

  private async heartbeat() {
    await (await db()).execute(sql`
      INSERT INTO workers (id, host, pools, in_process, started_at, seen_at, jobs_done)
      VALUES (${this.id}, ${hostname()}, ${JSON.stringify(this.pools)}, ${!!this.opts.inProcess}, now(), now(), ${this.jobsDone})
      ON CONFLICT (id) DO UPDATE SET seen_at = now(), jobs_done = EXCLUDED.jobs_done`);
  }

  private async loop(pool: Pool) {
    let idle = 0;
    while (!this.stopping) {
      let ran = false;
      try {
        ran = await this.runOne(pool);
      } catch (err) {
        this.log(`${pool} slot error: ${err instanceof Error ? err.message : err}`);
      }
      if (ran) idle = 0;
      else await sleep(Math.min(2_000, (this.opts.pollMs ?? 250) * 2 ** Math.min(3, idle++)));
    }
  }

  /** Claim and run one job from the pool. Returns false when the pool is empty. */
  async runOne(pool: Pool): Promise<boolean> {
    const job = await claim(pool, this.id, Math.ceil(this.timeoutMs() / 1000) + 60, this.opts.types);
    if (!job) return false;
    await this.execute(job);
    return true;
  }

  /** Process jobs until every pool is empty (tests, load test, `npm run worker -- --drain`). */
  async drain(maxJobs = Infinity): Promise<number> {
    let n = 0;
    for (;;) {
      let any = false;
      for (const pool of Object.keys(this.pools) as Pool[]) {
        if (n >= maxJobs) return n;
        if (await this.runOne(pool)) {
          any = true;
          n++;
        }
      }
      if (!any) return n;
    }
  }

  private timeoutMs() {
    return this.opts.jobTimeoutMs ?? (Number(process.env.JOB_TIMEOUT_MS) || 10 * 60_000);
  }

  private async execute(job: JobRow) {
    const type = job.type as JobType;
    const handler = this.handlers[type];
    const started = Date.now();
    try {
      if (!handler) throw new Error(`No handler for job type ${job.type}`);
      if (job.businessId && BUDGETED.includes(type) && budgetsEnforced()) {
        const b = await budgetLeft(job.businessId);
        if (b.left < JOB_COST_PAISE[type]) {
          await complete(job.id, { budget: b, note: "monthly AI budget used up" }, "skipped");
          return;
        }
      }
      const timeout = this.timeoutMs();
      let timer: NodeJS.Timeout | undefined;
      const res = await Promise.race([
        handler(job),
        new Promise<never>((_, rej) => {
          timer = setTimeout(() => rej(new Error(`timed out after ${Math.round(timeout / 1000)}s`)), timeout);
        }),
      ]).finally(() => clearTimeout(timer));
      await complete(job.id, res.result ?? null, res.state ?? "done");
      if (job.businessId && JOB_COST_PAISE[type] > 0 && res.state !== "skipped") {
        await recordUsage(job.businessId, JOB_COST_PAISE[type], res.aiCalls ?? 0);
      }
      this.jobsDone++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const outcome = await fail(job, msg);
      this.jobsFailed++;
      this.log(`${job.type}#${job.id} failed after ${Date.now() - started} ms (${outcome}): ${msg}`);
    }
  }
}

// ---- in-process worker for `npm run dev` / `npm start` on one machine ----

const g = globalThis as unknown as { __msWorker?: Worker };

export function inProcessWorker(): Worker | undefined {
  return g.__msWorker;
}

/** Start one worker inside the web server (hot-reload safe). The web app itself only enqueues. */
export async function startInProcessWorker(opts: WorkerOptions = {}) {
  if (g.__msWorker) return g.__msWorker;
  const w = new Worker({ inProcess: true, ...opts });
  g.__msWorker = w;
  await w.start();
  return w;
}

/** Is any worker alive (heartbeat in the last 2 minutes)? */
export async function workersOnline(): Promise<number> {
  const r = (await (await db()).execute(sql`SELECT count(*) AS n FROM workers WHERE seen_at > now() - interval '2 minutes'`)) as unknown as {
    rows: { n: number | string }[];
  };
  return Number(r.rows[0]?.n ?? 0);
}
