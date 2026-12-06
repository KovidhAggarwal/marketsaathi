import type { User } from "@/lib/db";
import { mockSignals, type InsightDraft } from "@/lib/intel/research";
import type { Insight } from "@/lib/types/intel";
import { daysUntil } from "@/lib/festivals";
import { exampleSportsAndWeather, localMoments } from "./moments";
import { realWeather, realWeatherEnabled } from "./weather";
import { liveLocalSearch, SEARCH_EVERY_MS } from "./search";

export type GatherOpts = {
  mode: "mock" | "live";
  /** Demo fast-forward offset: real forecasts and web search only make sense at real time (0). */
  clockOffsetDays: number;
  lastSearchAt?: string;
};

export type Gathered = { drafts: InsightDraft[]; searched: boolean; notes: string[] };

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Everything the Night Watchman looks at, in one place: festivals (all religions and regions),
 * shopping moments, local life seasons and city fairs, weather, matches and (live mode) a real
 * web search of local news and events. Slow work happens here, outside any state update.
 */
export async function gatherSignals(user: User, now: Date, opts: GatherOpts): Promise<Gathered> {
  const notes: string[] = [];
  const drafts: InsightDraft[] = [...mockSignals(user, now), ...localMoments(user, now)];
  const realTime = opts.clockOffsetDays === 0;

  let weatherDone = false;
  if (realTime && realWeatherEnabled()) {
    try {
      drafts.push(...(await realWeather(user, now)));
      weatherDone = true;
    } catch (e) {
      notes.push(`weather service unavailable (${errMsg(e)})`);
    }
  }

  let searched = false;
  const searchDue =
    !opts.lastSearchAt || Date.now() - new Date(opts.lastSearchAt).getTime() >= SEARCH_EVERY_MS;
  if (opts.mode === "live" && realTime && searchDue) {
    try {
      drafts.push(...(await liveLocalSearch(user, now)));
      searched = true;
    } catch (e) {
      notes.push(`web search failed (${errMsg(e)})`);
    }
  }

  // Example sports/weather only where real data isn't available.
  for (const d of exampleSportsAndWeather(user, now)) {
    if (d.source === "weather" && weatherDone) continue;
    if (d.source === "sports" && opts.mode === "live") continue;
    drafts.push(d);
  }
  return { drafts, searched, notes };
}

/** Days from `now` until the insight's moment (0 = today). Undefined if it has no date. */
export function daysAway(i: Pick<Insight, "when">, now: Date): number | undefined {
  return i.when ? daysUntil(i.when, now) : undefined;
}

/** Worth pinging the owner about right now: high relevance and happening within 10 days. */
export function isAlertWorthy(i: Insight, now: Date): boolean {
  if (i.relevance !== "high") return false;
  const d = daysAway(i, now);
  return d === undefined || (d >= 0 && d <= 10);
}

/** "What's coming up around you": live insights, soonest first. */
export function upcoming(insights: Insight[], now: Date, limit = 8): Insight[] {
  const nowMs = now.getTime();
  return insights
    .filter((i) => (!i.expiresAt || new Date(i.expiresAt).getTime() >= nowMs) && i.relevance !== "low")
    .filter((i) => (daysAway(i, now) ?? 0) >= 0)
    .sort((a, b) => (daysAway(a, now) ?? 0) - (daysAway(b, now) ?? 0) || (a.relevance === "high" ? -1 : 1))
    .slice(0, limit);
}
