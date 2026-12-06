// Date helpers on Indian Standard Time (UTC+5:30), so "Sunday" and "this week"
// mean the same thing for the owner whatever timezone the server runs in.

const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

/** YYYY-MM-DD in IST. */
export function istDate(d: Date): string {
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday, in IST. */
export function istWeekday(d: Date): number {
  return new Date(d.getTime() + IST_OFFSET_MS).getUTCDay();
}

/** Midnight IST of the given IST date, as a real Date. */
export function istMidnight(date: string): Date {
  return new Date(new Date(`${date}T00:00:00.000Z`).getTime() - IST_OFFSET_MS);
}

export function addDays(date: string, days: number): string {
  return new Date(new Date(`${date}T00:00:00.000Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The Monday–Sunday week (IST) that contains `now`.
 * startMs is Monday 00:00 IST; endMs is the following Monday 00:00 IST (exclusive).
 */
export function weekBounds(now: Date) {
  const today = istDate(now);
  const weekday = istWeekday(now);
  const sinceMonday = (weekday + 6) % 7;
  const weekStart = addDays(today, -sinceMonday);
  const weekEnd = addDays(weekStart, 6);
  const startMs = istMidnight(weekStart).getTime();
  return { weekStart, weekEnd, startMs, endMs: startMs + 7 * DAY_MS };
}

export function inRange(iso: string | undefined, startMs: number, endMs: number): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return t >= startMs && t < endMs;
}

export const DAY = DAY_MS;
