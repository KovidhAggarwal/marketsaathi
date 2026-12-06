import type { User } from "@/lib/db";
import { mockSignals, type InsightDraft } from "@/lib/intel/research";
import type { Insight } from "@/lib/types/intel";
import { daysUntil } from "@/lib/festivals";
import { businessProfile, type CategoryKind } from "@/lib/intel/profile";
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

export const CATEGORY_KINDS: CategoryKind[] = ["food", "fashion", "beauty", "general"];

/** A city-level signal: written for one category kind ("*" = the same for everyone), in scan order. */
export type CityDraft = InsightDraft & { kind: CategoryKind | "*"; seq: number };

export type CityGathered = { drafts: CityDraft[]; searched: boolean; weather: boolean; notes: string[] };

/** A stand-in business used to write city-level signals for one category kind. */
export function cityUser(cityName: string, kind: CategoryKind): User {
  return {
    id: `city:${kind}`,
    createdAt: new Date(0).toISOString(),
    plan: "free",
    credits: 0,
    renewsOn: "",
    onboarding: {
      ownerName: "",
      businessName: "",
      product: "",
      category: kind,
      city: cityName,
      targetCustomer: "",
      priceRange: "",
      monthlyBudget: "",
      language: "",
      story: "",
    },
    profile: null,
    brandKit: null,
    chosenName: null,
    calendar: null,
    checklist: {},
    ledger: [],
  };
}

/**
 * CITY SCOUT gathering: everything happening in one city on one day, written once for each
 * category kind and shared by every business there. Slow/paid work (Open-Meteo forecast, live web
 * search) happens here ONCE per city instead of once per business.
 */
export async function gatherCitySignals(
  cityName: string,
  now: Date,
  opts: { mode: "mock" | "live"; realTime: boolean; searchDue: boolean; kinds?: CategoryKind[] },
): Promise<CityGathered> {
  const kinds = opts.kinds ?? CATEGORY_KINDS;
  const notes: string[] = [];
  const drafts: CityDraft[] = [];
  const push = (kind: CityDraft["kind"], list: InsightDraft[]) => {
    for (const d of list) drafts.push({ ...d, kind, seq: drafts.length });
  };

  // 1. Festivals: the same for every business.
  push("*", mockSignals(cityUser(cityName, "general"), now).filter((d) => d.source === "festival"));
  // 2. Shopping moments, life seasons, city fairs.
  for (const k of kinds) push(k, localMoments(cityUser(cityName, k), now));

  // 3. Real forecast (one fetch per city, advice per kind).
  let weather = false;
  if (opts.realTime && realWeatherEnabled()) {
    try {
      for (const k of kinds) push(k, await realWeather(cityUser(cityName, k), now));
      weather = true;
    } catch (e) {
      notes.push(`weather service unavailable (${errMsg(e)})`);
    }
  }

  // 4. Live web search: once per city per day.
  let searched = false;
  if (opts.mode === "live" && opts.realTime && opts.searchDue) {
    try {
      push("*", await liveLocalSearch(cityUser(cityName, "general"), now, "city"));
      searched = true;
    } catch (e) {
      notes.push(`web search failed (${errMsg(e)})`);
    }
  }

  // 5. Example sports/weather only where real data isn't available.
  for (const k of kinds) {
    push(
      k,
      exampleSportsAndWeather(cityUser(cityName, k), now).filter(
        (d) => !(d.source === "weather" && weather) && !(d.source === "sports" && opts.mode === "live"),
      ),
    );
  }
  return { drafts, searched, weather, notes };
}

/**
 * Per-business signals = a cheap filter of the city's signals by category kind, plus the
 * business-specific simulated research (trend / competitor / season) which needs no I/O.
 * Keeps the original order: festivals, business research, local moments, weather, search, examples.
 */
export function personaliseSignals(user: User, now: Date, city: CityDraft[]): InsightDraft[] {
  const kind = businessProfile(user).kind;
  const mine = city.filter((d) => d.kind === "*" || d.kind === kind).sort((a, b) => a.seq - b.seq);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const strip = ({ kind: _k, seq: _s, ...d }: CityDraft): InsightDraft => d;
  return [
    ...mine.filter((d) => d.source === "festival").map(strip),
    ...mockSignals(user, now).filter((d) => d.source !== "festival"),
    ...mine.filter((d) => d.source !== "festival").map(strip),
  ];
}

/**
 * Everything the Night Watchman looks at for one business, computed directly (no shared store).
 * The worker path uses the City Scout store instead (src/agent/city-scout.ts); both give the same list.
 */
export async function gatherSignals(user: User, now: Date, opts: GatherOpts): Promise<Gathered> {
  const searchDue =
    !opts.lastSearchAt || Date.now() - new Date(opts.lastSearchAt).getTime() >= SEARCH_EVERY_MS;
  const city = await gatherCitySignals(user.onboarding.city || "your city", now, {
    mode: opts.mode,
    realTime: opts.clockOffsetDays === 0,
    searchDue,
    kinds: [businessProfile(user).kind],
  });
  return { drafts: personaliseSignals(user, now, city.drafts), searched: city.searched, notes: city.notes };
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
