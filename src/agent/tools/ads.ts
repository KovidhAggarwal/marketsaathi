import { randomUUID } from "crypto";
import { z } from "zod";
import type { AgentContext, AgentTool, ApprovalHandler, ModuleExports, ToolResult } from "../contract";
import { TOOL } from "../contract";
import type { AutopilotSettings, Post } from "@/lib/types/core";
import type { Ad, AdTargeting } from "@/lib/types/publishing";
import { createTask, findPost, logActivity, needsApproval } from "@/lib/store/core";
import { getConnector, type PlatformConnector } from "@/connectors";
import { deliveryFactor } from "@/connectors/simulated";
import { istDayKey, istMonthKey, nextIstMidnight } from "@/connectors/ist";

// MODULE: ads. Boosts the best published post to nearby people and keeps spend inside the owner's
// HARD caps (settings.adDailyMaxInr per India day across all ads, settings.adMonthlyMaxInr per month).
// All money maths is done in whole paise so rounding can never push spend over a cap.

export const MIN_DAILY_BUDGET_INR = 50; // below this Meta barely delivers in India
export const MAX_BOOST_DAYS = 7;
/** Pause an ad once it has spent this much and clicks cost more than POOR_CPC_INR. */
export const JUDGE_AFTER_INR = 250;
export const POOR_CPC_INR = 8;

const toPaise = (inr: number) => Math.round(inr * 100);
const toInr = (paise: number) => paise / 100;
export const rupees = (inr: number) => `₹${Math.round(inr).toLocaleString("en-IN")}`;
export const adHref = (id: string) => `/publishing#ad-${id}`;

// ---------------------------------------------------------------- budget maths (pure)

export function spentOnDayInr(ads: Ad[], day: string): number {
  return toInr(ads.reduce((sum, a) => sum + toPaise(a.spendByDay?.[day] ?? 0), 0));
}

export function spentInMonthInr(ads: Ad[], month: string): number {
  let p = 0;
  for (const a of ads) for (const [d, v] of Object.entries(a.spendByDay ?? {})) if (d.startsWith(month)) p += toPaise(v);
  return toInr(p);
}

export function budgetLeft(ads: Ad[], settings: Pick<AutopilotSettings, "adDailyMaxInr" | "adMonthlyMaxInr">, now: Date) {
  return {
    today: Math.max(0, toInr(toPaise(settings.adDailyMaxInr) - toPaise(spentOnDayInr(ads, istDayKey(now))))),
    month: Math.max(0, toInr(toPaise(settings.adMonthlyMaxInr) - toPaise(spentInMonthInr(ads, istMonthKey(now))))),
  };
}

/** Daily budget for a new boost: what was asked (default: the daily cap), never above either cap. */
export function proposeBudget(
  ads: Ad[],
  settings: Pick<AutopilotSettings, "adDailyMaxInr" | "adMonthlyMaxInr">,
  now: Date,
  requestedDailyInr?: number,
): { dailyBudgetInr: number; plannedDays: number } | null {
  const left = budgetLeft(ads, settings, now);
  const daily = Math.floor(Math.min(requestedDailyInr ?? settings.adDailyMaxInr, settings.adDailyMaxInr, left.month));
  if (daily < MIN_DAILY_BUDGET_INR) return null;
  const plannedDays = Math.max(1, Math.min(MAX_BOOST_DAYS, Math.floor(left.month / daily)));
  return { dailyBudgetInr: daily, plannedDays };
}

export type AccrualEvent = { adId: string; type: "monthly_cap" | "completed"; at: string };

/**
 * Spend simulated money on every active ad from where it last stopped up to `now`, India day by
 * India day. Mutates `ads`. Each slice spends dailyBudget × (hours/24) × delivery, clipped by:
 *   - the ad's own daily budget for that day,
 *   - settings.adDailyMaxInr minus what ALL ads already spent that India day,
 *   - settings.adMonthlyMaxInr minus what ALL ads already spent that month.
 * When the monthly cap is used up the ad is paused. Idempotent: re-running for the same `now` adds nothing.
 */
export function accrueSpend(
  ads: Ad[],
  settings: Pick<AutopilotSettings, "adDailyMaxInr" | "adMonthlyMaxInr">,
  now: Date,
  factor: (adId: string, day: string) => number = deliveryFactor,
): AccrualEvent[] {
  const events: AccrualEvent[] = [];
  const dayCap = toPaise(settings.adDailyMaxInr);
  const monthCap = toPaise(settings.adMonthlyMaxInr);
  const dayPaise = (day: string) => ads.reduce((s, a) => s + toPaise(a.spendByDay?.[day] ?? 0), 0);
  const monthPaise = (month: string) => toPaise(spentInMonthInr(ads, month));

  const live = ads
    .filter((a) => a.status === "active" && a.startedAt)
    .sort((a, b) => a.startedAt!.localeCompare(b.startedAt!));
  for (const ad of live) {
    ad.spendByDay ??= {};
    let t = new Date(ad.accruedThrough ?? ad.startedAt!);
    const end = new Date(Math.min(now.getTime(), ad.endsAt ? new Date(ad.endsAt).getTime() : Infinity));
    let cappedAt: Date | null = null;
    while (t < end) {
      const sliceEnd = new Date(Math.min(nextIstMidnight(t).getTime(), end.getTime()));
      const day = istDayKey(t);
      const month = day.slice(0, 7);
      const hours = (sliceEnd.getTime() - t.getTime()) / 3_600_000;
      const want = Math.floor(toPaise(ad.dailyBudgetInr) * (hours / 24) * factor(ad.id, day));
      const adDayLeft = toPaise(ad.dailyBudgetInr) - toPaise(ad.spendByDay[day] ?? 0);
      const dayLeft = dayCap - dayPaise(day);
      const monthLeft = monthCap - monthPaise(month);
      const spend = Math.max(0, Math.min(want, adDayLeft, dayLeft, monthLeft));
      if (spend > 0) ad.spendByDay[day] = toInr(toPaise(ad.spendByDay[day] ?? 0) + spend);
      if (monthLeft - spend < 100) {
        // Less than ₹1 left this month: stop.
        cappedAt = sliceEnd;
        break;
      }
      t = sliceEnd;
    }
    ad.spendInr = toInr(Object.values(ad.spendByDay).reduce((s, v) => s + toPaise(v), 0));
    if (cappedAt) {
      ad.accruedThrough = cappedAt.toISOString();
      ad.status = "paused";
      ad.pausedReason = `Your monthly ad budget of ${rupees(settings.adMonthlyMaxInr)} is used up. It stays paused until next month.`;
      events.push({ adId: ad.id, type: "monthly_cap", at: cappedAt.toISOString() });
      continue;
    }
    ad.accruedThrough = end.toISOString();
    if (ad.endsAt && new Date(ad.endsAt).getTime() <= now.getTime()) {
      ad.status = "completed";
      events.push({ adId: ad.id, type: "completed", at: ad.endsAt });
    }
  }
  return events;
}

/** A plain-language reason to pause, or null if the ad is doing fine. */
export function poorPerformanceReason(ad: Pick<Ad, "spendInr" | "results">): string | null {
  if (ad.spendInr < JUDGE_AFTER_INR) return null;
  if (ad.results.clicks === 0) return `No clicks after ${rupees(ad.spendInr)}. Paused to save your money.`;
  const cpc = ad.spendInr / ad.results.clicks;
  if (cpc > POOR_CPC_INR) {
    return `Each click cost ₹${cpc.toFixed(1)} (good is under ₹${POOR_CPC_INR}). Paused to save your money.`;
  }
  return null;
}

// ---------------------------------------------------------------- helpers

export function localTargeting(city: string): AdTargeting {
  return {
    city: city || "your city",
    radiusKm: 15,
    ageMin: 25,
    ageMax: 55,
    interests: ["Cooking", "Indian cuisine", "Gifting", "Festivals"],
  };
}

export function audienceText(t: AdTargeting) {
  return `${t.city} +${t.radiusKm} km · ages ${t.ageMin}–${t.ageMax} · ${t.interests.slice(0, 3).join(", ")}`;
}

function engagement(p: Post) {
  const m = p.metrics;
  return m ? m.likes + 2 * m.comments + 3 * m.saves + 3 * m.shares : 0;
}

function shortCaption(p: Post | undefined, n = 40) {
  if (!p) return "your post";
  const first = p.caption.split("\n")[0].trim();
  return first.length > n ? `${first.slice(0, n - 1)}…` : first;
}

function postExternalId(p: Post | undefined) {
  return p?.externalIds?.instagram ?? p?.externalIds?.facebook;
}

async function launch(connector: PlatformConnector, ad: Ad, post: Post | undefined, now: Date) {
  const startAt = now.toISOString();
  const endAt = new Date(now.getTime() + (ad.plannedDays ?? MAX_BOOST_DAYS) * 86_400_000).toISOString();
  const { externalId } = await connector.createAd({
    adId: ad.id,
    postExternalId: postExternalId(post),
    dailyBudgetInr: ad.dailyBudgetInr,
    targeting: ad.targeting ?? localTargeting(""),
    startAt,
    endAt,
  });
  return { externalId, startAt, endAt };
}

// ---------------------------------------------------------------- boost_best_post

const boostInput = z.object({
  postId: z.string().optional().describe("Boost this post instead of the best one."),
  dailyBudgetInr: z.number().positive().optional().describe("Daily budget; always clipped to the owner's caps."),
});

const boostBestPost: AgentTool<typeof boostInput> = {
  name: TOOL.boostBestPost,
  module: "ads",
  description:
    "Pick the best-performing published post and propose a local Meta ad (city +15 km, ages 25–55) within the owner's daily and monthly ad caps. Needs the owner's OK unless in full-auto mode.",
  input: boostInput,
  async run(ctx, input) {
    const s = ctx.state;
    const settings = s.core.settings;
    const ads = s.publishing.ads;
    const running = ads.find((a) => a.status === "active" || a.status === "awaiting_approval");
    if (running) return { ok: true, summary: "An ad is already running or waiting for approval.", data: { adId: running.id } };

    const boosted = new Set(ads.filter((a) => a.status !== "rejected").map((a) => a.postId));
    const candidates = s.core.posts.filter(
      (p) => p.status === "published" && (p.externalIds?.instagram || p.externalIds?.facebook) && !boosted.has(p.id),
    );
    const post = input.postId
      ? candidates.find((p) => p.id === input.postId)
      : [...candidates].sort((a, b) => engagement(b) - engagement(a))[0];
    if (!post) return { ok: true, summary: "No published post to boost yet." };

    const budget = proposeBudget(ads, settings, ctx.now, input.dailyBudgetInr);
    if (!budget) {
      await ctx.update((st) =>
        logActivity(st, {
          kind: "ads",
          status: "done",
          title: "Skipped ads: this month's ad budget is used up",
          detail: `Monthly cap ${rupees(settings.adMonthlyMaxInr)}. Change it in Settings if you want to spend more.`,
          href: "/publishing#ads",
        }),
      );
      return { ok: true, summary: "Monthly ad budget used up; not boosting." };
    }

    const targeting = localTargeting(ctx.user.onboarding.city);
    const ad: Ad = {
      id: randomUUID(),
      postId: post.id,
      campaignId: post.campaignId,
      createdAt: ctx.now.toISOString(),
      dailyBudgetInr: budget.dailyBudgetInr,
      plannedDays: budget.plannedDays,
      status: "awaiting_approval",
      audience: audienceText(targeting),
      targeting,
      spendInr: 0,
      spendByDay: {},
      results: { reach: 0, clicks: 0, messages: 0 },
    };
    const maxTotal = budget.dailyBudgetInr * budget.plannedDays;
    const ask = needsApproval(settings.mode, "ad");
    const launched = ask ? null : await launch(getConnector(s, "metaAds", ctx.userId), ad, post, ctx.now);

    return ctx.update((st) => {
      if (st.publishing.ads.some((a) => a.status === "active" || a.status === "awaiting_approval")) {
        return { ok: true, summary: "Another ad started meanwhile; not adding a second one." } satisfies ToolResult;
      }
      const plan = `${rupees(ad.dailyBudgetInr)}/day for ${budget.plannedDays} day${budget.plannedDays > 1 ? "s" : ""} (at most ${rupees(maxTotal)})`;
      if (launched) {
        Object.assign(ad, {
          status: "active",
          externalId: launched.externalId,
          startedAt: launched.startAt,
          endsAt: launched.endAt,
          accruedThrough: launched.startAt,
        });
        st.publishing.ads.unshift(ad);
        logActivity(st, {
          kind: "ads",
          status: "done",
          title: `Started boosting "${shortCaption(post)}" to people near ${targeting.city}`,
          detail: `${plan}. Audience: ${ad.audience}. Caps: ${rupees(settings.adDailyMaxInr)}/day, ${rupees(settings.adMonthlyMaxInr)}/month.`,
          href: adHref(ad.id),
        });
        return { ok: true, summary: `Ad launched: ${plan}.`, data: { adId: ad.id } } satisfies ToolResult;
      }
      st.publishing.ads.unshift(ad);
      createTask(
        st,
        {
          type: "approve_ad",
          title: `Boost "${shortCaption(post)}" for ${plan}?`,
          description: `Shown to ${ad.audience}. Your best post so far (${(post.metrics?.likes ?? 0).toLocaleString("en-IN")} likes, ${(post.metrics?.saves ?? 0).toLocaleString("en-IN")} saves). We never spend more than ${rupees(settings.adDailyMaxInr)}/day or ${rupees(settings.adMonthlyMaxInr)}/month.`,
          payload: { adId: ad.id, postId: post.id, dailyBudgetInr: ad.dailyBudgetInr, plannedDays: ad.plannedDays },
        },
        { kind: "ads", title: `Ad idea ready: boost "${shortCaption(post)}" for ${rupees(ad.dailyBudgetInr)}/day. Waiting for your OK` },
      );
      return { ok: true, summary: `Proposed ad: ${plan}; waiting for approval.`, data: { adId: ad.id } } satisfies ToolResult;
    });
  },
};

// ---------------------------------------------------------------- approve_ad

/** "make it ₹150/day" -> 150 */
export function amountFromNote(note: string): number | null {
  const m = note.replace(/,/g, "").match(/(?:₹|rs\.?|inr)?\s*(\d{2,6})/i);
  return m ? Number(m[1]) : null;
}

const approveAd: ApprovalHandler = async (ctx, task) => {
  const adId = String(task.payload.adId ?? "");
  const ad = ctx.state.publishing.ads.find((a) => a.id === adId);
  if (!ad || ad.status !== "awaiting_approval") return { ok: true, summary: "Saved. That ad is no longer waiting, so nothing was started." };
  const settings = ctx.state.core.settings;
  const post = findPost(ctx.state, ad.postId);
  const note = task.ownerNote?.trim();

  if (task.status === "rejected") {
    return ctx.update((s) => {
      const a = s.publishing.ads.find((x) => x.id === adId);
      if (a) {
        a.status = "rejected";
        a.ownerNote = note;
      }
      logActivity(s, { kind: "ads", status: "done", title: "Okay, no ad this time. ₹0 spent", href: adHref(adId), taskId: task.id });
      return { ok: true, summary: "Ad rejected." };
    });
  }

  let daily = ad.dailyBudgetInr;
  if (note) {
    const asked = amountFromNote(note);
    if (asked === null) {
      return ctx.update((s) => {
        const a = s.publishing.ads.find((x) => x.id === adId);
        if (a) {
          a.status = "rejected";
          a.ownerNote = note;
        }
        logActivity(s, {
          kind: "ads",
          status: "done",
          title: "Didn't start the ad. Noted your feedback",
          detail: `You said: "${note}". We'll suggest a better one next time. ₹0 spent.`,
          href: adHref(adId),
          taskId: task.id,
        });
        return { ok: true, summary: `Ad not started; owner note: ${note}` };
      });
    }
    daily = asked;
  }
  const budget = proposeBudget(ctx.state.publishing.ads, settings, ctx.now, daily);
  if (!budget) {
    return ctx.update((s) => {
      const a = s.publishing.ads.find((x) => x.id === adId);
      if (a) a.status = "rejected";
      logActivity(s, {
        kind: "ads",
        status: "done",
        title: "Couldn't start the ad: this month's ad budget is used up",
        href: adHref(adId),
        taskId: task.id,
      });
      return { ok: false, summary: "Monthly cap reached." };
    });
  }

  const draft = { ...ad, dailyBudgetInr: budget.dailyBudgetInr, plannedDays: Math.min(ad.plannedDays ?? MAX_BOOST_DAYS, budget.plannedDays) };
  const launched = await launch(getConnector(ctx.state, "metaAds", ctx.userId), draft, post, ctx.now);
  return ctx.update((s) => {
    const a = s.publishing.ads.find((x) => x.id === adId);
    if (!a || a.status !== "awaiting_approval") return { ok: false, summary: "That ad is no longer waiting." };
    Object.assign(a, {
      status: "active",
      dailyBudgetInr: draft.dailyBudgetInr,
      plannedDays: draft.plannedDays,
      externalId: launched.externalId,
      startedAt: launched.startAt,
      endsAt: launched.endAt,
      accruedThrough: launched.startAt,
      ownerNote: note,
    });
    const changed = note && draft.dailyBudgetInr !== ad.dailyBudgetInr;
    logActivity(s, {
      kind: "ads",
      status: "done",
      title: `Ad is live: boosting "${shortCaption(post)}" for ${rupees(a.dailyBudgetInr)}/day`,
      detail: `${changed ? `Changed to ${rupees(a.dailyBudgetInr)}/day as you asked${daily > settings.adDailyMaxInr ? ` (your cap is ${rupees(settings.adDailyMaxInr)}/day)` : ""}. ` : ""}Runs ${a.plannedDays} day(s) for ${a.audience}.`,
      href: adHref(a.id),
      taskId: task.id,
    });
    return { ok: true, summary: `Ad live at ₹${a.dailyBudgetInr}/day.` };
  });
};

// ---------------------------------------------------------------- optimize_ads

const optimizeInput = z.object({});

type AdChange = { before: string | undefined; ad: Ad; spentNow: number; event?: AccrualEvent["type"]; pause?: string };

async function planOptimization(ctx: AgentContext, connector: PlatformConnector): Promise<AdChange[]> {
  const settings = ctx.state.core.settings;
  const ads: Ad[] = structuredClone(ctx.state.publishing.ads);
  const before = new Map(ads.map((a) => [a.id, { accrued: a.accruedThrough, spend: a.spendInr, status: a.status }]));

  let events: AccrualEvent[] = [];
  if (connector.simulated) {
    events = accrueSpend(ads, settings, ctx.now);
  } else {
    // Real ads: Meta reports the spend. Attribute new spend to today and stop before the caps.
    for (const a of ads.filter((x) => x.status === "active" && x.externalId)) {
      const st = await connector.getAdStats({ externalId: a.externalId!, spendInr: a.spendInr });
      const delta = Math.max(0, st.spendInr - a.spendInr);
      const day = istDayKey(ctx.now);
      a.spendByDay = { ...a.spendByDay, [day]: (a.spendByDay?.[day] ?? 0) + delta };
      a.spendInr = st.spendInr;
      a.accruedThrough = ctx.now.toISOString();
      const left = budgetLeft(ads, settings, ctx.now);
      if (left.month < a.dailyBudgetInr) {
        a.status = "paused";
        a.pausedReason = `Paused before your monthly cap of ${rupees(settings.adMonthlyMaxInr)}.`;
        events.push({ adId: a.id, type: "monthly_cap", at: ctx.now.toISOString() });
      }
    }
  }

  const changes: AdChange[] = [];
  for (const a of ads) {
    const b = before.get(a.id)!;
    if (a.accruedThrough === b.accrued && a.status === b.status) continue;
    if (a.externalId) {
      const st = await connector.getAdStats({ externalId: a.externalId, spendInr: a.spendInr });
      a.results = { reach: st.reach, clicks: st.clicks, messages: st.messages };
    }
    const event = events.find((e) => e.adId === a.id)?.type;
    let pause: string | undefined;
    if (a.status === "active") {
      const reason = poorPerformanceReason(a);
      if (reason) {
        a.status = "paused";
        a.pausedReason = reason;
        pause = reason;
      }
    }
    if (a.externalId && a.status === "paused" && b.status === "active") {
      await connector.updateAd({ externalId: a.externalId, status: "paused" });
    }
    changes.push({ before: b.accrued, ad: a, spentNow: a.spendInr - b.spend, event, pause });
  }
  return changes;
}

const optimizeAds: AgentTool<typeof optimizeInput> = {
  name: TOOL.optimizeAds,
  module: "ads",
  description:
    "Update spend and results of running ads, pause ads that waste money, finish ads whose run ended, and stop everything at the owner's daily/monthly caps.",
  input: optimizeInput,
  async run(ctx) {
    const connector = getConnector(ctx.state, "metaAds", ctx.userId);
    const changes = await planOptimization(ctx, connector);
    if (changes.length === 0) return { ok: true, summary: "No running ads to update." };
    return ctx.update((s) => {
      const settings = s.core.settings;
      let applied = 0;
      for (const c of changes) {
        const live = s.publishing.ads.find((a) => a.id === c.ad.id);
        if (!live || live.accruedThrough !== c.before) continue; // another run got there first
        Object.assign(live, c.ad);
        applied++;
        const post = findPost(s, live.postId);
        const res = `${live.results.reach.toLocaleString("en-IN")} people reached, ${live.results.clicks} clicks, ${live.results.messages} messages`;
        if (c.spentNow > 0) {
          logActivity(s, {
            kind: "ads",
            status: "done",
            title: `Ad update: spent ${rupees(c.spentNow)} more boosting "${shortCaption(post)}"`,
            detail: `Total ${rupees(live.spendInr)} so far: ${res}.`,
            href: adHref(live.id),
          });
        }
        if (c.pause) {
          logActivity(s, { kind: "ads", status: "done", title: `Paused the ad for "${shortCaption(post)}"`, detail: c.pause, href: adHref(live.id) });
        } else if (c.event === "monthly_cap") {
          logActivity(s, {
            kind: "ads",
            status: "done",
            title: `Stopped ads: monthly budget of ${rupees(settings.adMonthlyMaxInr)} reached`,
            detail: "Your cap is a hard limit. Nothing more will be spent this month.",
            href: adHref(live.id),
          });
        } else if (c.event === "completed") {
          logActivity(s, {
            kind: "ads",
            status: "done",
            title: `Finished boosting "${shortCaption(post)}": ${rupees(live.spendInr)} spent`,
            detail: `${res}.`,
            href: adHref(live.id),
          });
        }
      }
      const left = budgetLeft(s.publishing.ads, settings, ctx.now);
      return {
        ok: true,
        summary: `Updated ${applied} ad(s). Left today ${rupees(left.today)}, this month ${rupees(left.month)}.`,
        data: { applied, left },
      };
    });
  },
};

export const ads: ModuleExports = {
  tools: [boostBestPost, optimizeAds] as unknown as AgentTool[],
  approvalHandlers: { approve_ad: approveAd },
};
