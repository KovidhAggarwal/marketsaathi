import { sql } from "drizzle-orm";
import { rows } from "@/lib/db/client";
import { localISODate } from "@/lib/festivals";
import { PRIORITY } from "@/lib/jobs/queue";
import { SCOUT_EVERY_HOURS } from "./watchman";

/**
 * THE SCHEDULER CLOCK. Exactly one worker holds the "clock" lease at a time and, every 30 s,
 * turns the time of day into jobs with set-based SQL (one INSERT ... SELECT per kind, never a loop
 * over businesses):
 *   1. scout_city    for cities whose staggered scout slot has passed and that are due a re-scan
 *   2. daily_routine for businesses whose daily slot (07:00–10:59, spread by id) fell in this window
 *   3. publish       for businesses with scheduled posts that are due
 * Everything uses idempotency keys, so a clock that ticks twice (or two clocks during a lease
 * hand-over) never creates duplicate work.
 */

export type ClockReport = { holder: string; day: string; fromMinute: number; minute: number; scouts: number; routines: number; publishes: number };

const LEASE_SEC = 90;

async function takeLease(holder: string): Promise<{ day?: string; minute?: number } | null> {
  const got = await rows<{ state: { day?: string; minute?: number } }>(sql`
    INSERT INTO leases (name, holder, expires_at, state) VALUES ('clock', ${holder}, now() + make_interval(secs => ${LEASE_SEC}), '{}'::jsonb)
    ON CONFLICT (name) DO UPDATE SET holder = EXCLUDED.holder, expires_at = EXCLUDED.expires_at
      WHERE leases.holder = EXCLUDED.holder OR leases.expires_at < now()
    RETURNING state`);
  return got[0]?.state ?? null;
}

export async function clockTick(holder: string, now = new Date()): Promise<ClockReport | null> {
  const state = await takeLease(holder);
  if (!state) return null; // another worker holds the clock

  const day = localISODate(now);
  const minute = now.getHours() * 60 + now.getMinutes();
  const fromMinute = state.day === day && typeof state.minute === "number" ? Math.min(state.minute + 1, minute) : 0;

  // 1. City Scout: each city in its own slot, re-scanned every SCOUT_EVERY_HOURS.
  const bucket = Math.floor(now.getHours() / SCOUT_EVERY_HOURS);
  const scouts = await rows(sql`
    INSERT INTO jobs (type, pool, city_key, payload, priority, idempotency_key)
    SELECT 'scout_city', 'ai', c.city_key, '{}'::jsonb, ${PRIORITY.routine}::smallint, 'scout:' || c.city_key || ':' || ${day} || ':' || ${bucket}
    FROM cities c
    WHERE c.businesses > 0 AND c.scout_slot <= ${minute}
      AND (c.last_scout_at IS NULL OR c.last_scout_at < now() - make_interval(hours => ${SCOUT_EVERY_HOURS}))
    ON CONFLICT (idempotency_key) DO NOTHING
    RETURNING id`);

  // 2. Daily routines whose slot is in (last tick, now]. Paused businesses are skipped.
  let routines: unknown[] = [];
  if (process.env.DAILY_AUTORUN !== "0" && process.env.WATCH_AUTORUN !== "0") {
    routines = await rows(sql`
      INSERT INTO jobs (type, pool, business_id, city_key, payload, priority, idempotency_key)
      SELECT 'daily_routine', 'ai', b.id, b.city_key, '{}'::jsonb, ${PRIORITY.routine}::smallint, 'daily:' || b.id || ':' || ${day}
      FROM businesses b JOIN autopilot_settings s ON s.business_id = b.id
      WHERE b.status = 'active' AND b.daily_slot BETWEEN ${fromMinute} AND ${minute}
        AND NOT s.paused AND (s.last_daily_on IS NULL OR s.last_daily_on < ${day}::date)
      ON CONFLICT (idempotency_key) DO NOTHING
      RETURNING id`);
  }

  // 3. Publishing sweep: posts whose (agent-clock) time has come.
  let publishes: unknown[] = [];
  if (process.env.PUBLISH_SWEEP !== "0") {
    const slot = `${day}T${String(Math.floor(minute / 5) * 5).padStart(4, "0")}`;
    publishes = await rows(sql`
      INSERT INTO jobs (type, pool, business_id, payload, priority, idempotency_key)
      SELECT DISTINCT 'publish', 'publish', p.business_id, '{}'::jsonb, ${PRIORITY.routine}::smallint, 'publish:' || p.business_id || ':' || ${slot}
      FROM posts p JOIN autopilot_settings s ON s.business_id = p.business_id
      WHERE p.status = 'scheduled' AND NOT s.paused
        AND p.scheduled_for <= now() + make_interval(days => s.clock_offset_days)
      ON CONFLICT (idempotency_key) DO NOTHING
      RETURNING id`);
  }

  // 4. Token care: one refresh_tokens job a day, from 03:00 (quiet hours).
  if (minute >= 180) {
    await rows(sql`
      INSERT INTO jobs (type, pool, payload, priority, idempotency_key)
      VALUES ('refresh_tokens', 'publish', '{}'::jsonb, ${PRIORITY.background}::smallint, ${"refresh:" + day})
      ON CONFLICT (idempotency_key) DO NOTHING
      RETURNING id`);
  }

  await rows(sql`UPDATE leases SET state = ${JSON.stringify({ day, minute })}::jsonb WHERE name = 'clock' AND holder = ${holder} RETURNING name`);
  return { holder, day, fromMinute, minute, scouts: scouts.length, routines: routines.length, publishes: publishes.length };
}
