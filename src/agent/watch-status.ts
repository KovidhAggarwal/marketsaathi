import { getUser } from "@/lib/db";
import { getAutopilot } from "@/lib/store/autopilot";
import { agentNow } from "@/lib/store/core";
import { upcoming, daysAway } from "@/lib/watch";
import { WATCH_INTERVAL_MIN } from "./watchman";
import { watchLoopStatus } from "./watch-loop";

export type WatchStatus = {
  on: boolean;
  paused: boolean;
  loopRunning: boolean;
  intervalMin: number;
  city: string;
  checks: number;
  lastCheckAt?: string;
  nextCheckAt?: string;
  upcoming: {
    id: string;
    key?: string;
    source: string;
    title: string;
    suggestion?: string;
    when?: string;
    daysAway?: number;
    relevance: string;
    simulated?: boolean;
    url?: string;
  }[];
};

export async function watchStatus(userId: string): Promise<WatchStatus> {
  const user = (await getUser(userId))!;
  const s = await getAutopilot(userId);
  const now = agentNow(s);
  const w = s.intel.watch;
  const loop = watchLoopStatus();
  const intervalMs = WATCH_INTERVAL_MIN * 60_000;
  const recent = w.lastCheckAt ? Date.now() - new Date(w.lastCheckAt).getTime() < 2 * intervalMs : false;
  return {
    on: !s.core.settings.paused && (loop.running || recent),
    paused: s.core.settings.paused,
    loopRunning: loop.running,
    intervalMin: WATCH_INTERVAL_MIN,
    city: user.onboarding.city,
    checks: w.checks,
    lastCheckAt: w.lastCheckAt,
    nextCheckAt: w.lastCheckAt ? new Date(new Date(w.lastCheckAt).getTime() + intervalMs).toISOString() : undefined,
    upcoming: upcoming(s.intel.insights, now).map((i) => ({
      id: i.id,
      key: i.key,
      source: i.source,
      title: i.title,
      suggestion: i.suggestion,
      when: i.when,
      daysAway: daysAway(i, now),
      relevance: i.relevance,
      simulated: i.simulated,
      url: i.url,
    })),
  };
}

