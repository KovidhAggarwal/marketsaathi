import { sql } from "drizzle-orm";
import { db, rows } from "../db/client";
import * as t from "../db/schema";

// A job queue in plain Postgres (works the same on PGlite and hosted Postgres):
//  - claim with FOR UPDATE SKIP LOCKED, so many workers never take the same job
//  - at most ONE running job per business (partial unique index jobs_one_running_per_business)
//  - idempotency keys (ON CONFLICT DO NOTHING): enqueueing the same thing twice is a no-op
//  - retries with exponential backoff + jitter, then "dead" (the dead-letter list)
//  - leases: a crashed worker's jobs are re-queued when locked_until passes

export const JOB_TYPES = [
  "scout_city", // City Scout: gather a city's signals once, store them, fan out wake-ups
  "wake_business", // Night Watchman check for one business (personalise city signals, alert)
  "daily_routine", // the full daily marketing routine for one business
  "run_now", // owner clicked "Run now"
  "fast_forward", // demo: skip ahead N days
  "render_media", // sharp/ffmpeg work (media pool)
  "publish", // publish due posts + collect metrics (publish pool)
  "inbound", // webhook from Meta/WhatsApp/Google: a new message, comment or review arrived
  "owner_action", // an owner click in the app (run a tool / answer an approval), done by a worker
  "refresh_tokens", // daily: refresh / health-check Meta and WhatsApp tokens (src/lib/meta/refresh.ts)
] as const;
export type JobType = (typeof JOB_TYPES)[number];

export type Pool = "ai" | "media" | "publish";

export const JOB_POOL: Record<JobType, Pool> = {
  scout_city: "ai",
  wake_business: "ai",
  daily_routine: "ai",
  run_now: "ai",
  fast_forward: "ai",
  render_media: "media",
  publish: "publish",
  inbound: "ai",
  owner_action: "ai", // media pool when it renders images/Reels (see src/agent/owner.ts)
  refresh_tokens: "publish",
};

/** Owner-initiated work jumps the queue. */
export const PRIORITY = { owner: 10, inbound: 5, routine: 0, background: -5 } as const;

export type JobRow = typeof t.jobs.$inferSelect;

export type EnqueueInput = {
  type: JobType;
  /** Defaults to JOB_POOL[type]. */
  pool?: Pool;
  businessId?: string | null;
  cityKey?: string | null;
  payload?: Record<string, unknown>;
  priority?: number;
  runAt?: Date;
  maxAttempts?: number;
  /** Same key = same job: a second enqueue does nothing (even after the first one finished). */
  idempotencyKey?: string;
};

/** Enqueue one job. Returns its id, or null when the idempotency key already exists. */
export async function enqueue(job: EnqueueInput): Promise<number | null> {
  const [r] = await (await db())
    .insert(t.jobs)
    .values({
      type: job.type,
      pool: job.pool ?? JOB_POOL[job.type],
      businessId: job.businessId ?? null,
      cityKey: job.cityKey ?? null,
      payload: job.payload ?? {},
      priority: job.priority ?? PRIORITY.routine,
      runAt: (job.runAt ?? new Date()).toISOString(),
      maxAttempts: job.maxAttempts ?? 5,
      idempotencyKey: job.idempotencyKey ?? null,
    })
    .onConflictDoNothing({ target: t.jobs.idempotencyKey })
    .returning({ id: t.jobs.id });
  return r?.id ?? null;
}

export async function getJob(id: number): Promise<JobRow | null> {
  const r = await rows<Record<string, unknown>>(sql`SELECT * FROM jobs WHERE id = ${id}`);
  return r[0] ? toJob(r[0]) : null;
}

export async function getJobByKey(key: string): Promise<JobRow | null> {
  const r = await rows<Record<string, unknown>>(sql`SELECT * FROM jobs WHERE idempotency_key = ${key}`);
  return r[0] ? toJob(r[0]) : null;
}

const isoOrNull = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

function toJob(r: Record<string, unknown>): JobRow {
  return {
    id: Number(r.id),
    type: r.type as string,
    pool: r.pool as string,
    businessId: (r.business_id as string) ?? null,
    cityKey: (r.city_key as string) ?? null,
    payload: r.payload,
    state: r.state as string,
    priority: Number(r.priority),
    runAt: isoOrNull(r.run_at)!,
    attempts: Number(r.attempts),
    maxAttempts: Number(r.max_attempts),
    idempotencyKey: (r.idempotency_key as string) ?? null,
    lockedBy: (r.locked_by as string) ?? null,
    lockedUntil: isoOrNull(r.locked_until),
    lastError: (r.last_error as string) ?? null,
    result: r.result ?? null,
    createdAt: isoOrNull(r.created_at)!,
    startedAt: isoOrNull(r.started_at),
    finishedAt: isoOrNull(r.finished_at),
  };
}

function isUniqueViolation(err: unknown) {
  const e = err as { code?: string; cause?: { code?: string }; message?: string };
  return e?.code === "23505" || e?.cause?.code === "23505" || /duplicate key|unique constraint/i.test(e?.message ?? "");
}

/**
 * Claim the next runnable job of a pool for this worker. Skips businesses that already have a
 * running job. Returns null when there is nothing to do.
 */
export async function claim(pool: Pool, workerId: string, leaseSec = 600, types?: JobType[]): Promise<JobRow | null> {
  const typeFilter = types?.length ? sql`AND j.type IN (${sql.join(types.map((x) => sql`${x}`), sql`, `)})` : sql``;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const r = await rows<Record<string, unknown>>(sql`
        WITH next AS (
          SELECT j.id FROM jobs j
          WHERE j.state = 'queued' AND j.pool = ${pool} AND j.run_at <= now() ${typeFilter}
            AND (j.business_id IS NULL OR NOT EXISTS (
              SELECT 1 FROM jobs r WHERE r.business_id = j.business_id AND r.state = 'running'))
          ORDER BY j.priority DESC, j.run_at
          LIMIT 1
          FOR UPDATE SKIP LOCKED
        )
        UPDATE jobs SET state = 'running', locked_by = ${workerId},
          locked_until = now() + make_interval(secs => ${leaseSec}),
          attempts = attempts + 1, started_at = now()
        FROM next WHERE jobs.id = next.id
        RETURNING jobs.*`);
      return r[0] ? toJob(r[0]) : null;
    } catch (err) {
      // Two workers raced for jobs of the same business: the unique index refused one. Try again.
      if (isUniqueViolation(err)) continue;
      throw err;
    }
  }
  return null;
}

export async function complete(id: number, result: unknown = null, state: "done" | "skipped" = "done") {
  await (await db()).execute(sql`
    UPDATE jobs SET state = ${state}, result = ${JSON.stringify(result ?? null)}::jsonb, finished_at = now(),
      locked_by = NULL, locked_until = NULL
    WHERE id = ${id}`);
}

/** Backoff before retry n (1-based): 30s, 2m, 8m, 32m... capped at 2h, with ±20% jitter. */
export function backoffMs(attempt: number) {
  const base = Math.min(2 * 3_600_000, 30_000 * 4 ** Math.max(0, attempt - 1));
  return Math.round(base * (0.8 + Math.random() * 0.4));
}

/** Record a failure: retry later with backoff, or move to the dead-letter state after max attempts. */
export async function fail(job: Pick<JobRow, "id" | "attempts" | "maxAttempts">, error: string, opts: { retry?: boolean } = {}) {
  const retry = opts.retry !== false && job.attempts < job.maxAttempts;
  const msg = error.slice(0, 2000);
  if (retry) {
    const runAt = new Date(Date.now() + backoffMs(job.attempts)).toISOString();
    await (await db()).execute(sql`
      UPDATE jobs SET state = 'queued', last_error = ${msg}, run_at = ${runAt}, locked_by = NULL, locked_until = NULL
      WHERE id = ${job.id}`);
  } else {
    await (await db()).execute(sql`
      UPDATE jobs SET state = 'dead', last_error = ${msg}, finished_at = now(), locked_by = NULL, locked_until = NULL
      WHERE id = ${job.id}`);
  }
  return retry ? "retry" : "dead";
}

/** Put jobs whose worker vanished (lease expired) back in the queue. */
export async function reapExpired(): Promise<number> {
  const r = await rows(sql`
    UPDATE jobs SET state = CASE WHEN attempts >= max_attempts THEN 'dead' ELSE 'queued' END,
      last_error = coalesce(last_error, '') || ' [lease expired]', locked_by = NULL, locked_until = NULL,
      finished_at = CASE WHEN attempts >= max_attempts THEN now() ELSE NULL END
    WHERE state = 'running' AND locked_until < now()
    RETURNING id`);
  return r.length;
}

/** Move a dead job back to the queue (admin "retry"). */
export async function retryDead(id: number) {
  await (await db()).execute(sql`
    UPDATE jobs SET state = 'queued', attempts = 0, run_at = now(), finished_at = NULL WHERE id = ${id} AND state = 'dead'`);
}

/** Delete finished jobs older than `days` (keeps the table small; dead jobs are kept). */
export async function pruneFinished(days = 7): Promise<number> {
  const r = await rows(sql`
    DELETE FROM jobs WHERE state IN ('done', 'skipped') AND finished_at < now() - make_interval(days => ${days}) RETURNING id`);
  return r.length;
}

export async function hasActiveJob(businessId: string, types: JobType[]): Promise<boolean> {
  const r = await rows(sql`
    SELECT 1 FROM jobs WHERE business_id = ${businessId} AND state = 'running'
      AND type IN (${sql.join(types.map((x) => sql`${x}`), sql`, `)}) LIMIT 1`);
  return r.length > 0;
}

export async function queueStats(): Promise<Record<string, number>> {
  const r = await rows<{ state: string; n: string | number }>(sql`SELECT state, count(*) AS n FROM jobs GROUP BY state`);
  return Object.fromEntries(r.map((x) => [x.state, Number(x.n)]));
}

/**
 * Wait until a job finishes (polling its row). Used by owner clicks ("Run now") so the page can
 * still show the result while the work itself happens in a worker.
 */
export async function waitForJob(id: number, timeoutMs: number, pollMs = 250): Promise<JobRow | null> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const j = await getJob(id);
    if (!j || ["done", "skipped", "dead", "failed"].includes(j.state)) return j;
    if (Date.now() >= until) return j;
    await new Promise((r) => setTimeout(r, pollMs));
  }
}
