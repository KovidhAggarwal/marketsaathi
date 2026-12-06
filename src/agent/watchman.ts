import { getUser } from "@/lib/db";
import { aiMode } from "@/lib/ai/provider";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { agentNow, logActivity } from "@/lib/store/core";
import { mergeInsights } from "@/lib/intel/research";
import { isAlertWorthy, personaliseSignals } from "@/lib/watch";
import { businessProfile } from "@/lib/intel/profile";
import { citySignalsFor, ensureCityScan } from "./city-scout";

/**
 * NIGHT WATCHMAN: a light check for one business. It no longer polls: it runs when the City Scout
 * finds something new in the business's city (wake_business job), once a day before the daily
 * routine, and when the owner clicks "Check now". It reads the city's shared signals (gathered
 * once per city per day), personalises them for this business, and pings the owner once about
 * anything important and close. Unlike the daily routine it never posts or spends anything.
 */

/** How often the City Scout re-scans each city (hours). The UI shows it as the watch interval. */
export const SCOUT_EVERY_HOURS = Math.max(1, Number(process.env.SCOUT_EVERY_HOURS) || 6);
export const WATCH_INTERVAL_MIN = SCOUT_EVERY_HOURS * 60;
const MAX_ALERTS_PER_CHECK = 3;
const MAX_ALERTED_KEYS = 300;

export type WatchResult = { ok: boolean; summary: string; alerts: string[] };

export async function watchOnce(userId: string, opts: { manual?: boolean } = {}): Promise<WatchResult> {
  const user = await getUser(userId);
  if (!user) return { ok: false, summary: "Unknown user.", alerts: [] };
  const state = await getAutopilot(userId);
  if (state.core.settings.paused) return { ok: false, summary: "Autopilot is paused, so the watchman is resting.", alerts: [] };

  const now = agentNow(state);
  // Shared city data: scanned once per city per day (by the City Scout, or right now if nobody has yet).
  const { cityKey, day, scan } = await ensureCityScan(user.onboarding.city || "your city", now);
  const drafts = personaliseSignals(user, now, await citySignalsFor(cityKey, day, businessProfile(user).kind));
  const searchedAt = scan.searched ? new Date(scan.scanned_at).toISOString() : undefined;
  const searched = !!searchedAt && searchedAt !== state.intel.watch.lastSearchAt && aiMode() === "live";
  const notes = scan.notes ? [scan.notes] : [];

  return updateAutopilot(userId, (s) => {
    const { insights, added } = mergeInsights(s.intel.insights, drafts, now);
    s.intel.insights = insights;
    const w = s.intel.watch;
    w.checks += 1;
    w.lastCheckAt = new Date().toISOString(); // real time: this is the heartbeat, not agent logic
    if (searched) w.lastSearchAt = searchedAt;

    const alerted = new Set(w.alertedKeys);
    const fresh = insights.filter((i) => i.key && !alerted.has(i.key) && isAlertWorthy(i, now)).slice(0, MAX_ALERTS_PER_CHECK);
    const ping = s.core.settings.notifyOnWhatsApp ? " · Sent to your WhatsApp (simulated)" : "";
    for (const i of fresh) {
      logActivity(s, {
        kind: "research",
        status: "done",
        title: `🌙 Watchman: ${i.title}`,
        detail: (i.suggestion ?? i.detail) + ping,
        href: "/insights",
      });
      w.alertedKeys.push(i.key!);
    }
    if (w.alertedKeys.length > MAX_ALERTED_KEYS) w.alertedKeys = w.alertedKeys.slice(-MAX_ALERTED_KEYS);

    if (opts.manual && fresh.length === 0) {
      logActivity(s, {
        kind: "research",
        status: "done",
        title: "🌙 Watchman checked: all quiet",
        detail: `Watching ${insights.length} things around you. Nothing new and urgent.${notes.length ? ` (${notes.join("; ")})` : ""}`,
        href: "/insights",
      });
    }
    return {
      ok: true,
      summary: `Checked ${drafts.length} signals: ${added.length} new, ${fresh.length} alert${fresh.length === 1 ? "" : "s"}.`,
      alerts: fresh.map((i) => i.title),
    };
  });
}
