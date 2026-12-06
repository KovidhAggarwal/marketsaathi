// India Standard Time helpers (UTC+5:30, no DST). Budgets and "best time to post" are IST-based.

const IST_OFFSET_MS = 330 * 60_000;

/** "YYYY-MM-DD" of the India calendar day containing `d`. */
export function istDayKey(d: Date): string {
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** "YYYY-MM" India calendar month. */
export function istMonthKey(d: Date): string {
  return istDayKey(d).slice(0, 7);
}

/** UTC instant of an IST wall-clock time on a given IST day. */
export function istTime(dayKey: string, hour: number, minute = 0): Date {
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return new Date(`${dayKey}T${hh}:${mm}:00+05:30`);
}

/** Start (00:00 IST) of the next India day after `d`. */
export function nextIstMidnight(d: Date): Date {
  const key = istDayKey(d);
  return new Date(istTime(key, 0).getTime() + 86_400_000);
}

export function addIstDays(dayKey: string, days: number): string {
  return istDayKey(new Date(istTime(dayKey, 12).getTime() + days * 86_400_000));
}

/** e.g. "Tue 4 Nov, 7:30 pm" in IST. */
export function formatIst(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}
