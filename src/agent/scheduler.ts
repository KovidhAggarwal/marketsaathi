import { getAutopilot, updateAutopilot as rawUpdate } from "@/lib/store/autopilot";
import type { AutopilotState } from "@/lib/types/autopilot";
import { agentNow, logActivity } from "@/lib/store/core";
import { getRuntime } from "./runtime";
import type { AgentRuntime, RunReport } from "./runtime/types";

export type RunOutcome =
  | { ok: true; report: RunReport }
  | { ok: false; reason: "busy" | "paused" | "error"; summary: string };

// Per-user overlap guard. Kept on globalThis so Next.js dev hot reloads don't lose it.
const g = globalThis as unknown as { __msAgentRunning?: Set<string> };
const running = (g.__msAgentRunning ??= new Set<string>());

export function isAgentRunning(userId: string): boolean {
  return running.has(userId);
}

type Opts = { runtime?: AgentRuntime };

/**
 * updateAutopilot with a short retry on Windows file-lock errors (EPERM/EBUSY/EACCES on the
 * db.json rename while another handle has it open). A failed transaction persists nothing,
 * so re-running fn is safe.
 */
async function updateAutopilot<T>(userId: string, fn: (s: AutopilotState) => T): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await rawUpdate(userId, fn);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (attempt >= 4 || !code || !["EPERM", "EBUSY", "EACCES"].includes(code)) throw err;
      await new Promise((r) => setTimeout(r, 60 * 2 ** attempt));
    }
  }
}

async function withGuard<T>(userId: string, fn: () => Promise<T>): Promise<T | null> {
  if (running.has(userId)) return null;
  running.add(userId);
  try {
    return await fn();
  } finally {
    running.delete(userId);
  }
}

/** One day's routine. Assumes the caller holds the guard. */
async function runOnce(userId: string, opts: Opts): Promise<RunOutcome> {
  const state = await getAutopilot(userId);
  if (state.core.settings.paused) {
    return { ok: false, reason: "paused", summary: "Autopilot is paused. Turn it back on to let the agent work." };
  }

  const started = await updateAutopilot(userId, (s) =>
    logActivity(s, { kind: "system", status: "running", title: "Started today's work" }),
  );

  const markStarted = (status: "done" | "failed") =>
    updateAutopilot(userId, (s) => {
      // Our own "Started" line: flip its spinner off once the run ends.
      const e = s.core.activity.find((a) => a.id === started.id);
      if (e) e.status = status;
      s.core.lastRunAt = agentNow(s).toISOString();
    });

  try {
    const runtime = opts.runtime ?? (await getRuntime());
    const report = await runtime.run(userId);
    await markStarted("done");
    await updateAutopilot(userId, (s) => {
      logActivity(s, { kind: "system", status: "done", title: "Finished today's work", detail: report.summary });
    });
    return { ok: true, report };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await markStarted("failed");
    await updateAutopilot(userId, (s) => {
      logActivity(s, { kind: "system", status: "failed", title: "Today's work stopped early", detail: msg });
    });
    return { ok: false, reason: "error", summary: msg };
  }
}

/** Run the agent now for one user. Refuses (ok:false, "busy") if a run is already going. */
export async function runAgentNow(userId: string, opts: Opts = {}): Promise<RunOutcome> {
  const res = await withGuard(userId, () =>
    runOnce(userId, opts).catch(
      (err): RunOutcome => ({ ok: false, reason: "error", summary: err instanceof Error ? err.message : String(err) }),
    ),
  );
  return res ?? { ok: false, reason: "busy", summary: "The agent is already working. Watch the live feed." };
}

export const MAX_FAST_FORWARD_DAYS = 14;

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Tue 8 Dec" in India time, independent of server locale/ICU. */
function dayLabel(d: Date): string {
  const ist = new Date(d.getTime() + 5.5 * 3_600_000);
  return `${DAY_NAMES[ist.getUTCDay()]} ${ist.getUTCDate()} ${MONTH_NAMES[ist.getUTCMonth()]}`;
}

/**
 * Demo helper: moves the agent clock forward one day at a time and runs the routine each day.
 * Returns how many days were simulated.
 */
export async function fastForward(
  userId: string,
  days: number,
  opts: Opts = {},
): Promise<{ ok: boolean; days: number; outcomes: RunOutcome[]; summary: string }> {
  const n = Math.max(1, Math.min(MAX_FAST_FORWARD_DAYS, Math.floor(days) || 1));
  if ((await getAutopilot(userId)).core.settings.paused) {
    return { ok: false, days: 0, outcomes: [], summary: "Autopilot is paused. Turn it on first, then skip ahead." };
  }
  let moved = 0;
  const res = await withGuard(userId, async () => {
    const outcomes: RunOutcome[] = [];
    for (let i = 0; i < n; i++) {
      try {
        await updateAutopilot(userId, (s) => {
          s.core.clockOffsetDays += 1;
          logActivity(s, { kind: "system", status: "done", title: `⏩ Skipped ahead to ${dayLabel(agentNow(s))}` });
        });
        moved++;
        const out = await runOnce(userId, opts);
        outcomes.push(out);
        if (!out.ok && out.reason === "paused") break;
      } catch (err) {
        outcomes.push({ ok: false, reason: "error", summary: err instanceof Error ? err.message : String(err) });
        break;
      }
    }
    return outcomes;
  });
  if (!res) return { ok: false, days: 0, outcomes: [], summary: "The agent is already working. Try again in a moment." };
  const errors = res.filter((o) => !o.ok && o.reason === "error").length;
  return {
    ok: moved === n && errors === 0,
    days: moved,
    outcomes: res,
    summary:
      `Moved ahead ${moved} day${moved === 1 ? "" : "s"} and ran the agent each day.` +
      (errors ? ` ${errors} day${errors === 1 ? "" : "s"} had a problem; see the feed.` : ""),
  };
}
