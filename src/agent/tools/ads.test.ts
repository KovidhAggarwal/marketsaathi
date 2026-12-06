import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { addPost } from "@/lib/store/core";
import type { Ad } from "@/lib/types/publishing";
import { resolveTask, runTool } from "../context";
import {
  accrueSpend,
  amountFromNote,
  budgetLeft,
  poorPerformanceReason,
  proposeBudget,
  spentInMonthInr,
  spentOnDayInr,
} from "./ads";
import { addIstDays, istTime } from "@/connectors/ist";

const CAPS = { adDailyMaxInr: 300, adMonthlyMaxInr: 6000 };
const full = () => 1;

function ad(over: Partial<Ad> = {}): Ad {
  return {
    id: over.id ?? Math.random().toString(36).slice(2),
    postId: "p1",
    dailyBudgetInr: 300,
    status: "active",
    audience: "Ludhiana +15 km",
    startedAt: istTime("2025-10-01", 0).toISOString(),
    spendInr: 0,
    spendByDay: {},
    results: { reach: 0, clicks: 0, messages: 0 },
    ...over,
  };
}

/** Every IST day and month total stays within the caps. */
function expectWithinCaps(ads: Ad[], caps: typeof CAPS) {
  const days = new Set(ads.flatMap((a) => Object.keys(a.spendByDay ?? {})));
  for (const d of days) expect(spentOnDayInr(ads, d)).toBeLessThanOrEqual(caps.adDailyMaxInr);
  for (const m of new Set([...days].map((d) => d.slice(0, 7)))) {
    expect(spentInMonthInr(ads, m)).toBeLessThanOrEqual(caps.adMonthlyMaxInr);
  }
}

describe("ad budget caps (pure)", () => {
  it("never exceeds ₹300/day and stops (pauses) exactly at ₹6,000/month", () => {
    const a = ad();
    const ads = [a];
    // Run hourly-ish for 40 days, like a scheduler would.
    let t = new Date(a.startedAt!);
    for (let i = 0; i < 40 * 6; i++) {
      t = new Date(t.getTime() + 4 * 3_600_000);
      accrueSpend(ads, CAPS, t, full);
      expectWithinCaps(ads, CAPS);
    }
    expect(spentInMonthInr(ads, "2025-10")).toBe(6000);
    expect(a.status).toBe("paused");
    expect(a.pausedReason).toMatch(/monthly ad budget/);
    expect(spentInMonthInr(ads, "2025-11")).toBe(0); // paused: nothing spills into November
    expect(a.spendInr).toBe(6000);
  });

  it("is idempotent: running twice for the same moment spends nothing extra", () => {
    const ads = [ad()];
    const t = istTime("2025-10-03", 15);
    accrueSpend(ads, CAPS, t, full);
    const once = ads[0].spendInr;
    accrueSpend(ads, CAPS, t, full);
    accrueSpend(ads, CAPS, t, full);
    expect(ads[0].spendInr).toBe(once);
    expect(once).toBeCloseTo(300 * 2 + 300 * (15 / 24), 1);
  });

  it("two ads share the daily cap", () => {
    const ads = [ad({ id: "a", dailyBudgetInr: 250 }), ad({ id: "b", dailyBudgetInr: 250 })];
    accrueSpend(ads, CAPS, istTime("2025-10-08", 0), full);
    expectWithinCaps(ads, CAPS);
    for (let i = 0; i < 7; i++) expect(spentOnDayInr(ads, addIstDays("2025-10-01", i))).toBe(300);
  });

  it("respects an ad's own daily budget below the cap and delivery under 100%", () => {
    const ads = [ad({ dailyBudgetInr: 120 })];
    accrueSpend(ads, CAPS, istTime("2025-10-04", 0), () => 0.9);
    expect(spentOnDayInr(ads, "2025-10-01")).toBe(108);
    expect(ads[0].spendInr).toBe(324);
  });

  it("obeys caps lowered mid-month immediately (even below what was already spent)", () => {
    const ads = [ad()];
    accrueSpend(ads, CAPS, istTime("2025-10-11", 0), full); // ₹3,000 spent
    expect(ads[0].spendInr).toBe(3000);
    const lowered = { adDailyMaxInr: 100, adMonthlyMaxInr: 2500 };
    accrueSpend(ads, lowered, istTime("2025-10-15", 0), full);
    expect(ads[0].spendInr).toBe(3000); // nothing more
    expect(ads[0].status).toBe("paused");
  });

  it("finishes ads whose planned run ended, without spending past the end", () => {
    const start = istTime("2025-10-01", 0);
    const ads = [ad({ endsAt: new Date(start.getTime() + 3 * 86_400_000).toISOString() })];
    accrueSpend(ads, CAPS, istTime("2025-10-10", 0), full);
    expect(ads[0].status).toBe("completed");
    expect(ads[0].spendInr).toBe(900);
  });

  it("proposeBudget clamps requests to caps and refuses when the month is used up", () => {
    const now = istTime("2025-10-05", 12);
    expect(proposeBudget([], CAPS, now, 1000)).toEqual({ dailyBudgetInr: 300, plannedDays: 7 });
    expect(proposeBudget([], CAPS, now, 150)?.dailyBudgetInr).toBe(150);
    const spent = [ad({ spendByDay: { "2025-10-01": 5900 }, status: "completed" })];
    expect(proposeBudget(spent, CAPS, now)).toEqual({ dailyBudgetInr: 100, plannedDays: 1 });
    const done = [ad({ spendByDay: { "2025-10-01": 5980 }, status: "completed" })];
    expect(proposeBudget(done, CAPS, now)).toBeNull();
    expect(budgetLeft(done, CAPS, now)).toEqual({ today: 300, month: 20 });
  });

  it("flags poor performers only after enough spend", () => {
    expect(poorPerformanceReason({ spendInr: 100, results: { reach: 900, clicks: 1, messages: 0 } })).toBeNull();
    expect(poorPerformanceReason({ spendInr: 300, results: { reach: 4000, clicks: 25, messages: 2 } })).toMatch(/₹12/);
    expect(poorPerformanceReason({ spendInr: 300, results: { reach: 4000, clicks: 80, messages: 9 } })).toBeNull();
  });

  it("reads amounts from owner notes", () => {
    expect(amountFromNote("make it ₹150/day")).toBe(150);
    expect(amountFromNote("Rs 1,000 per day")).toBe(1000);
    expect(amountFromNote("use the reel instead")).toBeNull();
  });
});

describe("ads tools", () => {
  const T0 = new Date("2025-10-20T04:30:00.000Z"); // 10:00 IST

  beforeEach(() => {
    useTempDb();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(T0);
  });
  afterEach(() => vi.useRealTimers());

  async function userWithPublished() {
    const user = await createDemoUser();
    const ids = await updateAutopilot(user.id, (s) => {
      const mk = (caption: string, likes: number, saves: number) =>
        addPost(s, {
          channels: ["instagram", "facebook"],
          kind: "reel",
          caption,
          hashtags: [],
          mediaIds: [],
          status: "published",
          publishedAt: "2025-10-18T14:00:00.000Z",
          externalIds: { instagram: `sim_ig_${caption.length}`, facebook: `sim_fb_${caption.length}` },
          metrics: { reach: 3000, likes, comments: 10, saves, shares: 5, updatedAt: T0.toISOString() },
        }).id;
      return { weak: mk("Weak post", 50, 2), best: mk("Diwali Gift Box reel", 180, 40) };
    });
    return { user, ...ids };
  }

  it("boost_best_post proposes the best post within caps and waits for approval", async () => {
    const { user, best } = await userWithPublished();
    const res = await runTool(user.id, "boost_best_post", { dailyBudgetInr: 5000 });
    expect(res.ok).toBe(true);
    const s = await getAutopilot(user.id);
    const a = s.publishing.ads[0];
    expect(a.postId).toBe(best);
    expect(a.status).toBe("awaiting_approval");
    expect(a.dailyBudgetInr).toBe(300);
    expect(a.audience).toMatch(/Ludhiana \+15 km · ages 25–55/);
    const task = s.core.tasks.find((t) => t.type === "approve_ad")!;
    expect(task.payload.adId).toBe(a.id);

    // No second proposal while one is pending.
    await runTool(user.id, "boost_best_post");
    expect((await getAutopilot(user.id)).publishing.ads).toHaveLength(1);

    await resolveTask(user.id, task.id, "approved");
    const after = (await getAutopilot(user.id)).publishing.ads[0];
    expect(after.status).toBe("active");
    expect(after.externalId).toMatch(/^sim_ad_/);
    expect(after.startedAt).toBe(T0.toISOString());
  });

  it("approve_ad: note with amount changes budget (capped); note without amount or reject = ₹0", async () => {
    const { user } = await userWithPublished();
    await runTool(user.id, "boost_best_post");
    let s = await getAutopilot(user.id);
    await resolveTask(user.id, s.core.tasks[0].id, "approved", { ownerNote: "only ₹150 per day please" });
    s = await getAutopilot(user.id);
    expect(s.publishing.ads[0]).toMatchObject({ status: "active", dailyBudgetInr: 150 });

    // second user: reject
    const u2 = await userWithPublished();
    await runTool(u2.user.id, "boost_best_post");
    let s2 = await getAutopilot(u2.user.id);
    await resolveTask(u2.user.id, s2.core.tasks[0].id, "approved", { ownerNote: "use the other photo" });
    s2 = await getAutopilot(u2.user.id);
    expect(s2.publishing.ads[0].status).toBe("rejected");
    expect(s2.publishing.ads[0].spendInr).toBe(0);
  });

  it("full_auto launches directly; optimize_ads never breaks caps over 5 weeks", async () => {
    const { user } = await userWithPublished();
    await updateAutopilot(user.id, (s) => {
      s.core.settings.mode = "full_auto";
    });
    await runTool(user.id, "boost_best_post");
    let s = await getAutopilot(user.id);
    expect(s.core.tasks).toHaveLength(0);
    expect(s.publishing.ads[0].status).toBe("active");

    for (let h = 6; h <= 35 * 24; h += 6) {
      vi.setSystemTime(new Date(T0.getTime() + h * 3_600_000));
      await runTool(user.id, "optimize_ads");
      // Keep boosting whenever the last ad finished or was paused.
      await runTool(user.id, "boost_best_post");
    }
    s = await getAutopilot(user.id);
    expectWithinCaps(s.publishing.ads, CAPS);
    expect(s.publishing.ads.reduce((x, a) => x + a.spendInr, 0)).toBeGreaterThan(0);
    expect(s.core.activity.some((a) => a.kind === "ads" && a.href?.startsWith("/publishing#ad-"))).toBe(true);

    // Same moment again: no extra spend.
    const before = s.publishing.ads.map((a) => a.spendInr);
    await runTool(user.id, "optimize_ads");
    expect((await getAutopilot(user.id)).publishing.ads.map((a) => a.spendInr)).toEqual(before);
  });
});
