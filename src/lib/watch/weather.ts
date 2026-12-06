import type { User } from "@/lib/db";
import { localISODate } from "@/lib/festivals";
import { businessProfile } from "@/lib/intel/profile";
import type { InsightDraft } from "@/lib/intel/research";

// Real 7-day forecast from Open-Meteo (free, no API key). Only used when the agent clock is
// real time (no demo fast-forward) and not under tests. Note: Open-Meteo's free tier is for
// non-commercial use; a paid plan (or another provider) is needed once customers pay.

const TIMEOUT_MS = 5000;
const CACHE_MS = 3 * 3_600_000;
type Cached = { at: number; place: { name: string } | null; daily: NonNullable<Forecast["daily"]> | null };
const g = globalThis as unknown as { __msWeatherForecast?: Map<string, Cached> };
const cache = (g.__msWeatherForecast ??= new Map<string, Cached>());

export function realWeatherEnabled() {
  return !process.env.VITEST && process.env.WATCH_REAL_WEATHER !== "0";
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  if (!res.ok) throw new Error(`Weather service said ${res.status}`);
  return (await res.json()) as T;
}

type Geo = { results?: { latitude: number; longitude: number; name: string }[] };
type Forecast = { daily?: { time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_sum: number[] } };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dayName = (isoDate: string) => DAYS[new Date(isoDate + "T12:00:00").getDay()];

/** Weather signals for the business's city, or [] if the city/forecast can't be found. Throws on network errors. */
export async function realWeather(user: User, now: Date): Promise<InsightDraft[]> {
  const p = businessProfile(user);
  const city = p.city.trim();
  if (!city) return [];
  // The forecast is cached per city (shared by every business there); the advice differs by category.
  let hit = cache.get(city.toLowerCase());
  if (!hit || Date.now() - hit.at >= CACHE_MS) {
    const geo = await getJson<Geo>(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&countryCode=IN&language=en&format=json`,
    );
    const found = geo.results?.[0];
    let daily: Cached["daily"] = null;
    if (found) {
      const f = await getJson<Forecast>(
        `https://api.open-meteo.com/v1/forecast?latitude=${found.latitude}&longitude=${found.longitude}` +
          `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Asia%2FKolkata&forecast_days=7`,
      );
      daily = f.daily ?? null;
    }
    hit = { at: Date.now(), place: found ? { name: found.name } : null, daily };
    cache.set(city.toLowerCase(), hit);
  }
  const place = hit.place;
  const d = hit.daily;
  if (!place || !d) return [];

  const food = p.kind === "food";
  const drafts: InsightDraft[] = [];
  const expires = new Date(now.getTime() + 2 * 86_400_000).toISOString();
  const pick = (test: (i: number) => boolean) => d.time.findIndex((_, i) => test(i));

  const cold = pick((i) => d.temperature_2m_min[i] <= 6);
  if (cold >= 0) {
    drafts.push({
      key: `weather:cold:${d.time[cold]}`,
      source: "weather",
      title: `Cold night coming: ${Math.round(d.temperature_2m_min[cold])}°C on ${dayName(d.time[cold])} in ${place.name}`,
      detail: "Cold evenings keep people at home, cooking warm food and ordering online.",
      suggestion: food ? "Post a hot saag or chai masala Reel that evening and offer home delivery." : "Push warm, cosy items and home delivery.",
      relevance: "high",
      when: d.time[cold],
      simulated: false,
      expiresAt: expires,
    });
  }
  const hot = pick((i) => d.temperature_2m_max[i] >= 40);
  if (hot >= 0) {
    drafts.push({
      key: `weather:heat:${d.time[hot]}`,
      source: "weather",
      title: `Very hot day: ${Math.round(d.temperature_2m_max[hot])}°C on ${dayName(d.time[hot])} in ${place.name}`,
      detail: "People avoid going out in the afternoon and shop on their phones in the evening.",
      suggestion: food ? "Cooling recipes with your product; post after 7 pm." : "Post after 7 pm when people scroll indoors.",
      relevance: "high",
      when: d.time[hot],
      simulated: false,
      expiresAt: expires,
    });
  }
  const rain = pick((i) => d.precipitation_sum[i] >= 5);
  if (rain >= 0) {
    drafts.push({
      key: `weather:rain:${d.time[rain]}`,
      source: "weather",
      title: `Rain on ${dayName(d.time[rain])} in ${place.name} (${Math.round(d.precipitation_sum[rain])} mm)`,
      detail: "Rainy days keep people indoors: chai, pakoras and online orders go up.",
      suggestion: food ? "A chai masala + pakora post that afternoon." : "A rainy-day offer for people stuck at home.",
      relevance: "high",
      when: d.time[rain],
      simulated: false,
      expiresAt: expires,
    });
  }
  if (!drafts.length) {
    const i = 0;
    drafts.push({
      key: `weather:normal:${localISODate(now)}`,
      source: "weather",
      title: `Weather in ${place.name} looks normal this week (${Math.round(d.temperature_2m_min[i])}–${Math.round(d.temperature_2m_max[i])}°C)`,
      detail: "No cold wave, heatwave or heavy rain in the next 7 days.",
      relevance: "low",
      when: d.time[0],
      simulated: false,
      expiresAt: expires,
    });
  }
  return drafts;
}
