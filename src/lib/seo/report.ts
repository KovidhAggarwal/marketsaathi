import { z } from "zod";
import type { User } from "@/lib/db";
import { askStructured, LIGHT_MODEL } from "@/lib/ai/structured";
import type { AutopilotState } from "@/lib/types/autopilot";
import type { Post } from "@/lib/types/core";
import type { WeeklyReport, WeeklyReportMetrics, WeeklyReportTotals } from "@/lib/types/intel";
import { businessName } from "./profile";
import { fmt, inr } from "./format";
import { DAY, addDays, inRange, istDate, weekBounds } from "./time";

// Weekly report: reads every slice (read-only), tolerating empty or not-yet-built slices.

export const INITIAL_GBP_STATS = { views: 140, calls: 6, directions: 4 };

const arr = <T,>(v: T[] | undefined | null): T[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export { inr, fmt };

/** CRM may add an orders list on its branch; read it only if it looks like one. */
function crmOrders(state: AutopilotState): { at: string; amountInr: number }[] | null {
  const raw = (state.crm as unknown as Record<string, unknown>)?.orders;
  if (!Array.isArray(raw)) return null;
  return raw.flatMap((o) => {
    if (!o || typeof o !== "object") return [];
    const r = o as Record<string, unknown>;
    const at = typeof r.at === "string" ? r.at : typeof r.createdAt === "string" ? r.createdAt : undefined;
    if (!at) return [];
    return [{ at, amountInr: num(r.amountInr ?? r.totalInr ?? r.amount) }];
  });
}

export type ReportData = {
  weekStart: string;
  weekEnd: string;
  metrics: WeeklyReportMetrics;
  totals: WeeklyReportTotals;
  topPosts: { id: string; caption: string; reach: number }[];
  dailyReach: { day: string; reach: number }[];
  reelVsPhoto?: { reel: number; photo: number }; // average reach per post
  lowReviews: number;
};

export function buildReportData(state: AutopilotState, now: Date, prev?: WeeklyReport): ReportData {
  const { weekStart, weekEnd, startMs, endMs } = weekBounds(now);
  const within = (iso?: string) => inRange(iso, startMs, endMs);

  // Posts (social; Google posts are counted in the Google section)
  const posts = arr(state.core?.posts).filter(
    (p) => p.status === "published" && within(p.publishedAt) && p.kind !== "gbp_update",
  );
  const reachOf = (p: Post) => num(p.metrics?.reach);
  const reach = posts.reduce((n, p) => n + reachOf(p), 0);
  const likes = posts.reduce((n, p) => n + num(p.metrics?.likes), 0);
  const topPosts = [...posts]
    .sort((a, b) => reachOf(b) - reachOf(a))
    .slice(0, 3)
    .map((p) => ({ id: p.id, caption: p.caption.slice(0, 90), reach: reachOf(p) }));
  const dailyReach = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(weekStart, i);
    return { day, reach: posts.filter((p) => istDate(new Date(p.publishedAt!)) === day).reduce((n, p) => n + reachOf(p), 0) };
  });
  const avg = (kind: (p: Post) => boolean) => {
    const list = posts.filter(kind);
    return list.length ? list.reduce((n, p) => n + reachOf(p), 0) / list.length : 0;
  };
  const reelAvg = avg((p) => p.kind === "reel");
  const photoAvg = avg((p) => p.kind === "photo" || p.kind === "carousel");

  // CRM
  const contacts = arr(state.crm?.contacts);
  const messages = contacts.reduce(
    (n, c) => n + arr(c.messages).filter((m) => m.from === "customer" && within(m.at)).length,
    0,
  );
  const newContacts = contacts.filter((c) => within(c.createdAt)).length;
  const hotLeads = contacts.filter(
    (c) => c.stage === "hot_lead" && (within(c.createdAt) || arr(c.messages).some((m) => within(m.at))),
  ).length;
  const totalOrders = contacts.reduce((n, c) => n + num(c.totalOrders), 0);
  const totalRevenue = contacts.reduce((n, c) => n + num(c.totalSpentInr), 0);
  let orders: number;
  let revenueInr: number;
  const orderList = crmOrders(state);
  if (orderList) {
    const week = orderList.filter((o) => within(o.at));
    orders = week.length;
    revenueInr = week.reduce((n, o) => n + o.amountInr, 0);
  } else if (prev?.totals) {
    orders = Math.max(0, totalOrders - prev.totals.orders);
    revenueInr = Math.max(0, totalRevenue - prev.totals.revenueInr);
  } else {
    const buyers = contacts.filter((c) => within(c.lastOrderAt));
    orders = buyers.length;
    revenueInr = buyers.reduce((n, c) => n + (c.totalOrders ? num(c.totalSpentInr) / c.totalOrders : 0), 0);
  }

  // Ads
  const ads = arr(state.publishing?.ads);
  const totalAdSpend = ads.reduce((n, a) => n + num(a.spendInr), 0);
  const adSpendInr = Math.max(0, prev?.totals ? totalAdSpend - prev.totals.adSpendInr : totalAdSpend);
  const settings = state.core.settings;

  // Google
  const g = state.intel?.google;
  const gViews = num(g?.stats?.views);
  const gCalls = num(g?.stats?.calls);
  const gDirs = num(g?.stats?.directions);
  const base = prev?.totals
    ? { views: prev.totals.gbpViews, calls: prev.totals.gbpCalls, directions: prev.totals.gbpDirections }
    : INITIAL_GBP_STATS;
  const reviewsThisWeek = arr(g?.reviews).filter((r) => within(r.at));

  return {
    weekStart,
    weekEnd,
    metrics: {
      reach,
      messages,
      orders,
      adSpendInr,
      newContacts,
      revenueInr: Math.round(revenueInr),
      postsPublished: posts.length,
      likes,
      hotLeads,
      adCapInr: settings.adDailyMaxInr * 7,
      adMonthlyCapInr: settings.adMonthlyMaxInr,
      gbpViews: g ? Math.max(0, gViews - base.views) : 0,
      gbpCalls: g ? Math.max(0, gCalls - base.calls) : 0,
      gbpDirections: g ? Math.max(0, gDirs - base.directions) : 0,
      newReviews: reviewsThisWeek.length,
      avgRating: num(g?.rating),
    },
    totals: {
      adSpendInr: totalAdSpend,
      orders: totalOrders,
      revenueInr: totalRevenue,
      gbpViews: gViews,
      gbpCalls: gCalls,
      gbpDirections: gDirs,
    },
    topPosts,
    dailyReach,
    reelVsPhoto: reelAvg && photoAvg ? { reel: reelAvg, photo: photoAvg } : undefined,
    lowReviews: reviewsThisWeek.filter((r) => r.rating <= 3).length,
  };
}

export type Narrative = Pick<WeeklyReport, "headline" | "wins" | "learnings" | "nextWeekPlan">;

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function mockNarrative(d: ReportData, state: AutopilotState, user: User, now: Date): Narrative {
  const m = d.metrics;
  const name = businessName(user);
  const campaign = state.core.campaigns.find((c) => c.status === "active");

  const parts: string[] = [];
  if (m.reach) parts.push(`${fmt(m.reach)} people saw ${name}`);
  if (m.messages) parts.push(`${fmt(m.messages)} messaged you`);
  if (m.orders) parts.push(`${fmt(m.orders)} order${m.orders > 1 ? "s" : ""} came in (${inr(m.revenueInr)})`);
  const headline = parts.length
    ? `${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0]} this week.`
    : m.gbpViews
      ? `${fmt(m.gbpViews)} people found you on Google this week: next, let's get your posts going.`
      : "A quiet week. Let's get your first posts out so customers can find you.";

  const wins: string[] = [];
  if (m.postsPublished) {
    const top = d.topPosts[0];
    wins.push(
      `${m.postsPublished} post${m.postsPublished > 1 ? "s" : ""} went out on time` +
        (top && top.reach ? `. Best one reached ${fmt(top.reach)} people: “${top.caption.slice(0, 50)}${top.caption.length > 50 ? "…" : ""}”.` : "."),
    );
  }
  if (m.orders) wins.push(`${fmt(m.orders)} order${m.orders > 1 ? "s" : ""} worth ${inr(m.revenueInr)}.`);
  if (m.adSpendInr) wins.push(`Ads spent ${inr(m.adSpendInr)} of your ${inr(m.adCapInr)} weekly limit: never more.`);
  if (m.hotLeads) wins.push(`${m.hotLeads} ${m.hotLeads > 1 ? "people are" : "person is"} ready to buy: I'm following up with them.`);
  if (m.gbpViews)
    wins.push(`${fmt(m.gbpViews)} people found you on Google (${fmt(m.gbpCalls)} calls, ${fmt(m.gbpDirections)} asked for directions).`);
  if (m.newReviews)
    wins.push(`${m.newReviews} new Google review${m.newReviews > 1 ? "s" : ""}, rating now ${m.avgRating.toFixed(1)}★, and every one got a reply.`);
  if (!wins.length) wins.push("Your Google profile is set up and the agent is watching for customers.");

  const learnings: string[] = [];
  if (d.reelVsPhoto) {
    const ratio = d.reelVsPhoto.reel / d.reelVsPhoto.photo;
    learnings.push(
      ratio >= 1.2
        ? `Reels reached ${ratio.toFixed(1)}× more people than photos. Your real kitchen clips work!`
        : ratio <= 0.8
          ? "Photos did better than Reels this week: clear product shots with the price are working."
          : "Reels and photos did about the same: keep mixing both.",
    );
  }
  const bestDay = d.dailyReach.reduce((b, x, i) => (x.reach > b.reach ? { reach: x.reach, i } : b), { reach: 0, i: -1 });
  if (bestDay.i >= 0 && m.postsPublished >= 2) learnings.push(`${DAY_NAMES[bestDay.i]} posts got the most views.`);
  if (m.messages && !m.orders)
    learnings.push("People are asking but not buying yet: a clear price and a WhatsApp order link in every post can help.");
  if (m.orders && m.messages) learnings.push(`About 1 in ${Math.max(1, Math.round(m.messages / m.orders))} people who messaged ended up ordering.`);
  if (d.lowReviews)
    learnings.push(`${d.lowReviews} customer${d.lowReviews > 1 ? "s were" : " was"} unhappy on Google. I apologised publicly; a quick personal call will help.`);
  if (!learnings.length) learnings.push("Not enough data yet. After a week of posts I'll know what your customers like most.");

  const plan: string[] = [];
  if (campaign) {
    const left = Math.round((new Date(`${campaign.endDate}T23:59:59+05:30`).getTime() - now.getTime()) / DAY);
    plan.push(left > 0 ? `Keep pushing “${campaign.name}”: ${left} day${left > 1 ? "s" : ""} left.` : `Wrap up “${campaign.name}” and thank your buyers.`);
  } else {
    plan.push("Pick next week's campaign from the 3 ideas I'll send you.");
  }
  if (!m.postsPublished) plan.push("Upload 4 product photos and 2 short clips so I can make this week's posts.");
  else if (d.reelVsPhoto && d.reelVsPhoto.reel > d.reelVsPhoto.photo) plan.push("Make 2 more Reels from your clips.");
  else plan.push(`Post ${Math.max(3, m.postsPublished)} times again, at the times that worked best.`);
  if (m.postsPublished && m.adSpendInr < m.adCapInr * 0.5)
    plan.push(`Boost the best post with up to ${inr(state.core.settings.adDailyMaxInr)}/day, within your limit.`);
  if (m.hotLeads || m.messages) plan.push("Follow up with everyone who asked but didn't order.");
  plan.push("Keep your Google profile fresh with a new post and reply to every review.");

  return { headline, wins: wins.slice(0, 5), learnings: learnings.slice(0, 3), nextWeekPlan: plan.slice(0, 4) };
}

const NarrativeSchema = z.object({
  headline: z.string(),
  wins: z.array(z.string()),
  learnings: z.array(z.string()),
  nextWeekPlan: z.array(z.string()),
});

export async function liveNarrative(d: ReportData, state: AutopilotState, user: User): Promise<Narrative> {
  const campaign = state.core.campaigns.find((c) => c.status === "active");
  const out = await askStructured({
    schema: NarrativeSchema,
    model: LIGHT_MODEL,
    maxTokens: 2000,
    prompt: `Write this week's marketing report for ${user.onboarding.ownerName}, owner of "${businessName(user)}" (${user.onboarding.product}, ${user.onboarding.city}).
The owner is busy and not technical: very simple words, short sentences, numbers in ₹ and Indian digit grouping.
Use ONLY the numbers below; never invent results. If a number is 0, don't celebrate it.
Return: headline (one sentence), wins (max 4), learnings (max 3, what worked/didn't and why), nextWeekPlan (max 4 concrete actions the agent will take; ad spend must stay within the daily cap of ₹${state.core.settings.adDailyMaxInr}).
Active campaign: ${campaign ? `${campaign.name} (ends ${campaign.endDate})` : "none"}.
Week ${d.weekStart} to ${d.weekEnd} data (JSON): ${JSON.stringify({ metrics: d.metrics, topPosts: d.topPosts, dailyReach: d.dailyReach, reelVsPhoto: d.reelVsPhoto, unhappyReviews: d.lowReviews })}`,
  });
  return {
    headline: out.headline,
    wins: out.wins.slice(0, 4),
    learnings: out.learnings.slice(0, 3),
    nextWeekPlan: out.nextWeekPlan.slice(0, 4),
  };
}

/** The WhatsApp message the owner gets (simulated send). */
export function whatsappText(r: WeeklyReport, user: User): string {
  const m = r.metrics;
  return [
    `📊 *${businessName(user)}: weekly report* (${r.weekStart} to ${r.weekEnd ?? ""})`,
    r.headline,
    "",
    `👀 Reach: ${fmt(m.reach)} · 💬 Messages: ${fmt(m.messages)} · 🛒 Orders: ${fmt(m.orders)} (${inr(m.revenueInr)})`,
    `📍 Google: ${fmt(m.gbpViews)} views, ${fmt(m.gbpCalls)} calls · 💸 Ads: ${inr(m.adSpendInr)} of ${inr(m.adCapInr)}`,
    "",
    "✅ " + r.wins.slice(0, 3).join("\n✅ "),
    "",
    "Next week: " + r.nextWeekPlan.slice(0, 3).join(" · "),
  ].join("\n");
}
