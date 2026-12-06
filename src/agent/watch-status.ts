import { getUser } from "@/lib/db";
import { getAutopilot } from "@/lib/store/autopilot";
import { agentNow } from "@/lib/store/core";
import { upcoming, daysAway } from "@/lib/watch";
import { sql } from "drizzle-orm";
import { normaliseCity, rows } from "@/lib/db";
import { WATCH_INTERVAL_MIN } from "./watchman";
import { inProcessWorker, workersOnline } from "./worker";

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
  // "On" = some worker is alive to run the City Scout and wake-ups (in-process or `npm run worker`).
  const loopRunning = !!inProcessWorker() || (await workersOnline()) > 0;
  const intervalMs = WATCH_INTERVAL_MIN * 60_000;
  const recent = w.lastCheckAt ? Date.now() - new Date(w.lastCheckAt).getTime() < 2 * intervalMs : false;
  // Next check = the next City Scout scan of this city.
  const [city] = await rows<{ last_scout_at: string | null }>(sql`SELECT last_scout_at FROM cities WHERE city_key = ${normaliseCity(user.onboarding.city)}`);
  const lastScan = city?.last_scout_at ? new Date(city.last_scout_at).getTime() : w.lastCheckAt ? new Date(w.lastCheckAt).getTime() : undefined;
  return {
    on: !s.core.settings.paused && (loopRunning || recent),
    paused: s.core.settings.paused,
    loopRunning,
    intervalMin: WATCH_INTERVAL_MIN,
    city: user.onboarding.city,
    checks: w.checks,
    lastCheckAt: w.lastCheckAt,
    nextCheckAt: lastScan ? new Date(Math.max(Date.now() + 60_000, lastScan + intervalMs)).toISOString() : undefined,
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

