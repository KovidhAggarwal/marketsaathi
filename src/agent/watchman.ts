import { getUser } from "@/lib/db";
import { aiMode } from "@/lib/ai/provider";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { agentNow, logActivity } from "@/lib/store/core";
import { mergeInsights } from "@/lib/intel/research";
import { gatherSignals, isAlertWorthy } from "@/lib/watch";

/**
 * NIGHT WATCHMAN: a light check that runs all day, every WATCH_INTERVAL_MINUTES, for every business.
 * It refreshes everything happening around the business (festivals, local events, weather,
 * matches, salary week, sale days, news in live mode) and pings the owner once about anything
 * important and close. Unlike the daily routine it never posts or spends anything.
 */

export const WATCH_INTERVAL_MIN = Math.max(1, Number(process.env.WATCH_INTERVAL_MINUTES) || 15);
const MAX_ALERTS_PER_CHECK = 3;
const MAX_ALERTED_KEYS = 300;

export type WatchResult = { ok: boolean; summary: string; alerts: string[] };

export async function watchOnce(userId: string, opts: { manual?: boolean } = {}): Promise<WatchResult> {
  const user = await getUser(userId);
  if (!user) return { ok: false, summary: "Unknown user.", alerts: [] };
  const state = await getAutopilot(userId);
  if (state.core.settings.paused) return { ok: false, summary: "Autopilot is paused, so the watchman is resting.", alerts: [] };

  const now = agentNow(state);
  const { drafts, searched, notes } = await gatherSignals(user, now, {
    mode: aiMode(),
    clockOffsetDays: state.core.clockOffsetDays,
    lastSearchAt: state.intel.watch.lastSearchAt,
  });

  return updateAutopilot(userId, (s) => {
    const { insights, added } = mergeInsights(s.intel.insights, drafts, now);
    s.intel.insights = insights;
    const w = s.intel.watch;
    w.checks += 1;
    w.lastCheckAt = new Date().toISOString(); // real time: this is the heartbeat, not agent logic
    if (searched) w.lastSearchAt = w.lastCheckAt;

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
