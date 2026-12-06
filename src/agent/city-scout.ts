import { sql } from "drizzle-orm";
import { aiMode } from "@/lib/ai/provider";
import { db, rows, withTx } from "@/lib/db/client";
import { normaliseCity } from "@/lib/db";
import * as t from "@/lib/db/schema";
import { localISODate } from "@/lib/festivals";
import { CATEGORY_KINDS, gatherCitySignals, isAlertWorthy, type CityDraft } from "@/lib/watch";
import { PRIORITY } from "@/lib/jobs/queue";
import type { Insight } from "@/lib/types/intel";

/**
 * CITY SCOUT: gathers what is happening in ONE city (festivals, fairs, shopping moments, weather,
 * matches and, in live mode, one web search) once, stores it in city_signals, and wakes up only
 * the businesses a NEW, urgent signal matters to (same city, matching category kind).
 * 4,000 towns x 1 scan = 4,000 scans a day, instead of 10 lakh per-business checks every 15 minutes.
 */

export const SEARCH_ONCE_PER_DAY = true;

export type ScoutResult = {
  cityKey: string;
  day: string;
  signals: number;
  newKeys: number;
  woke: number;
  searched: boolean;
  notes: string[];
};

type ScanRow = { searched: boolean; weather: boolean; scanned_at: string; signals: number; notes: string | null };

async function getScan(cityKey: string, day: string): Promise<ScanRow | null> {
  const r = await rows<ScanRow>(sql`SELECT searched, weather, scanned_at, signals, notes FROM city_scans WHERE city_key = ${cityKey} AND day = ${day}`);
  return r[0] ?? null;
}

async function cityName(cityKey: string, fallback?: string): Promise<string> {
  const r = await rows<{ name: string }>(sql`SELECT name FROM cities WHERE city_key = ${cityKey}`);
  if (r[0]) return r[0].name;
  if (!fallback) throw new Error(`Unknown city ${cityKey}`);
  await (await db()).insert(t.cities).values({ cityKey, name: fallback }).onConflictDoNothing();
  return fallback;
}

/**
 * Scan one city for one day and store the signals. `now` defaults to real time; a business whose
 * demo clock runs ahead gets a scan for its own (simulated) day, without real weather/search.
 */
export async function scoutCity(
  cityKey: string,
  opts: { now?: Date; fanOut?: boolean; cityName?: string } = {},
): Promise<ScoutResult> {
  const now = opts.now ?? new Date();
  const day = localISODate(now);
  const realTime = day === localISODate(new Date());
  const name = await cityName(cityKey, opts.cityName);
  const prev = await getScan(cityKey, day);
  const mode = aiMode();

  // Slow work first, outside any transaction.
  const g = await gatherCitySignals(name, now, {
    mode,
    realTime,
    searchDue: !(SEARCH_ONCE_PER_DAY && prev?.searched),
  });

  const fresh = await withTx(async (d) => {
    // Keep yesterday's search results for today if we didn't search again.
    const values = g.drafts.map((x) => ({
      cityKey,
      day,
      kind: x.kind,
      key: x.key,
      source: x.source,
      relevance: x.relevance,
      data: x,
    }));
    if (!g.searched) {
      // Re-scans the same day keep the earlier search findings; only the other signals are replaced.
      await d.execute(sql`DELETE FROM city_signals WHERE city_key = ${cityKey} AND day = ${day} AND key NOT LIKE 'search:%'`);
    } else {
      await d.execute(sql`DELETE FROM city_signals WHERE city_key = ${cityKey} AND day = ${day}`);
    }
    for (let i = 0; i < values.length; i += 500) {
      await d.insert(t.citySignals).values(values.slice(i, i + 500)).onConflictDoNothing();
    }
    const total = await rows<{ n: number | string }>(sql`SELECT count(*) AS n FROM city_signals WHERE city_key = ${cityKey} AND day = ${day}`);
    await d.execute(sql`
      INSERT INTO city_scans (city_key, day, scanned_at, searched, weather, signals, notes)
      VALUES (${cityKey}, ${day}, now(), ${g.searched}, ${g.weather}, ${Number(total[0]?.n ?? 0)}, ${g.notes.join("; ") || null})
      ON CONFLICT (city_key, day) DO UPDATE SET scanned_at = now(),
        searched = city_scans.searched OR EXCLUDED.searched, weather = EXCLUDED.weather,
        signals = EXCLUDED.signals, notes = EXCLUDED.notes`);
    if (realTime) await d.execute(sql`UPDATE cities SET last_scout_at = now() WHERE city_key = ${cityKey}`);

    // Which signals has this city never seen before?
    if (!values.length) return [] as CityDraft[];
    const keyRows = values.map((v) => sql`(${cityKey}, ${v.kind}, ${v.key})`);
    const inserted = await rows<{ kind: string; key: string }>(sql`
      INSERT INTO city_signal_keys (city_key, kind, key) VALUES ${sql.join(keyRows, sql`, `)}
      ON CONFLICT DO NOTHING RETURNING kind, key`);
    const isNew = new Set(inserted.map((r) => `${r.kind}|${r.key}`));
    return g.drafts.filter((x) => isNew.has(`${x.kind}|${x.key}`));
  });

  let woke = 0;
  if (opts.fanOut !== false && realTime) {
    const urgent = fresh.filter((x) => isAlertWorthy({ ...x, id: "", at: now.toISOString() } as Insight, now));
    if (urgent.length) {
      const kinds = urgent.some((x) => x.kind === "*") ? CATEGORY_KINDS : [...new Set(urgent.map((x) => x.kind))];
      woke = await fanOutWake(cityKey, kinds, `${day}T${now.getHours()}`, urgent.slice(0, 3).map((x) => x.title));
    }
  }
  return { cityKey, day, signals: g.drafts.length, newKeys: fresh.length, woke, searched: g.searched, notes: g.notes };
}

/**
 * Enqueue one wake_business job per affected business, in ONE statement (no per-business round
 * trips), spread over the next WAKE_SPREAD_MIN minutes so a big city doesn't spike the workers.
 */
export async function fanOutWake(cityKey: string, kinds: string[], scanId: string, reasons: string[]): Promise<number> {
  const spreadMin = Math.max(0, Number(process.env.WAKE_SPREAD_MIN ?? 10));
  const payload = JSON.stringify({ reason: "new_city_signal", signals: reasons });
  const r = await rows(sql`
    INSERT INTO jobs (type, pool, business_id, city_key, payload, priority, run_at, idempotency_key)
    SELECT 'wake_business', 'ai', b.id, b.city_key, ${payload}::jsonb, ${PRIORITY.routine},
      now() + make_interval(secs => floor(random() * ${spreadMin * 60})::int), 'wake:' || b.id || ':' || ${scanId}
    FROM businesses b
    WHERE b.city_key = ${cityKey} AND b.status = 'active'
      AND b.category_kind IN (${sql.join(kinds.map((k) => sql`${k}`), sql`, `)})
    ON CONFLICT (idempotency_key) DO NOTHING
    RETURNING id`);
  return r.length;
}

/** The city's stored signals for a day, for one category kind (plus the "*" ones), in scan order. */
export async function citySignalsFor(cityKey: string, day: string, kind: string): Promise<CityDraft[]> {
  const r = await rows<{ data: CityDraft }>(sql`
    SELECT data FROM city_signals WHERE city_key = ${cityKey} AND day = ${day} AND kind IN ('*', ${kind})`);
  return r.map((x) => x.data).sort((a, b) => a.seq - b.seq);
}

/**
 * Signals for a business's city and (agent) day. Uses the shared scan when it exists; otherwise
 * scans the city right now (first business of the day in that city, or a demo clock running ahead).
 */
export async function ensureCityScan(city: string, now: Date): Promise<{ cityKey: string; day: string; scan: ScanRow }> {
  const cityKey = normaliseCity(city);
  const day = localISODate(now);
  let scan = await getScan(cityKey, day);
  if (!scan) {
    // Fan out too: the other businesses in this city must hear about new urgent signals as well.
    await scoutCity(cityKey, { now, cityName: city.trim() || cityKey });
    scan = (await getScan(cityKey, day))!;
  }
  return { cityKey, day, scan };
}
