import { readDB } from "@/lib/db";
import { localISODate } from "@/lib/festivals";
import { getAutopilot } from "@/lib/store/autopilot";
import { agentNow } from "@/lib/store/core";
import { isAgentRunning, runAgentNow } from "./scheduler";
import { WATCH_INTERVAL_MIN, watchOnce } from "./watchman";

/**
 * The always-on loop. On a normal server (npm run dev / npm start) it is started once from
 * src/instrumentation.ts and runs forever. On serverless hosting, point a cron at
 * POST /api/agent/watch?all=1 (header x-cron-secret) every 15 minutes instead.
 *
 * Every tick, for every business: Night Watchman check, plus the full daily routine once a day
 * from 7 am (set WATCH_AUTORUN=0 to keep the daily routine manual).
 */

const DAILY_RUN_HOUR = 7;
const g = globalThis as unknown as { __msWatchLoop?: { timer: NodeJS.Timeout; startedAt: string }; __msWatchTicking?: boolean };

export function watchLoopStatus() {
  return g.__msWatchLoop ? { running: true, startedAt: g.__msWatchLoop.startedAt } : { running: false };
}

function dailyRunDue(lastRunAt: string | undefined, now: Date) {
  if (process.env.WATCH_AUTORUN === "0") return false;
  if (now.getHours() < DAILY_RUN_HOUR) return false;
  return !lastRunAt || localISODate(new Date(lastRunAt)) !== localISODate(now);
}

export async function watchAllUsers(): Promise<Record<string, string>> {
  if (g.__msWatchTicking) return {};
  g.__msWatchTicking = true;
  const results: Record<string, string> = {};
  try {
    const db = await readDB();
    for (const id of Object.keys(db.users)) {
      try {
        if (isAgentRunning(id)) {
          results[id] = "busy";
          continue;
        }
        const w = await watchOnce(id);
        results[id] = w.summary;
        const s = await getAutopilot(id);
        if (w.ok && dailyRunDue(s.core.lastRunAt, agentNow(s))) {
          const run = await runAgentNow(id);
          results[id] += run.ok ? ` Daily routine: ${run.report.summary}` : ` Daily routine skipped: ${run.summary}`;
        }
      } catch (err) {
        results[id] = `error: ${err instanceof Error ? err.message : String(err)}`;
      }
    }
  } finally {
    g.__msWatchTicking = false;
  }
  return results;
}

export function startWatchLoop() {
  if (g.__msWatchLoop) return; // already running (hot reload safe)
  const tick = () => {
    watchAllUsers().catch((err) => console.error("[watchman]", err));
  };
  const timer = setInterval(tick, WATCH_INTERVAL_MIN * 60_000);
  timer.unref?.();
  g.__msWatchLoop = { timer, startedAt: new Date().toISOString() };
  setTimeout(tick, 15_000).unref?.(); // first check shortly after the server starts
  console.log(`[watchman] Night Watchman is on: checking every ${WATCH_INTERVAL_MIN} min.`);
}
