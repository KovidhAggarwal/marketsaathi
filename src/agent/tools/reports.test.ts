import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { addCampaign, addPost } from "@/lib/store/core";
import { runTool } from "../context";
import { TOOL } from "../contract";
import { createProfile } from "@/lib/seo/profile";
import { weekBounds } from "@/lib/seo/time";

const SUNDAY = new Date("2026-11-01T12:30:00Z"); // Sunday 6 PM IST
const THURSDAY = new Date("2026-10-29T06:30:00Z");
const DAY = 86_400_000;

describe("reports: weekly_report", () => {
  beforeEach(() => {
    useTempDb();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SUNDAY);
  });
  afterEach(() => vi.useRealTimers());

  it("only runs on Sunday unless forced", async () => {
    vi.setSystemTime(THURSDAY);
    const user = await createDemoUser();
    const res = await runTool(user.id, TOOL.weeklyReport);
    expect(res.ok).toBe(true);
    expect(res.data).toMatchObject({ skipped: "not_sunday" });
    expect((await getAutopilot(user.id)).intel.reports).toHaveLength(0);

    const forced = await runTool(user.id, TOOL.weeklyReport, { force: true });
    expect(forced.ok).toBe(true);
    expect((await getAutopilot(user.id)).intel.reports).toHaveLength(1);
  });

  it("runs once per week", async () => {
    const user = await createDemoUser();
    await runTool(user.id, TOOL.weeklyReport);
    const second = await runTool(user.id, TOOL.weeklyReport, { force: true });
    expect(second.data).toMatchObject({ skipped: "already_sent" });
    expect((await getAutopilot(user.id)).intel.reports).toHaveLength(1);

    vi.setSystemTime(new Date(SUNDAY.getTime() + 7 * DAY));
    await runTool(user.id, TOOL.weeklyReport);
    const s = await getAutopilot(user.id);
    expect(s.intel.reports).toHaveLength(2);
    expect(s.intel.reports[0].weekStart).toBe("2026-11-02");
    expect(s.intel.reports[1].weekStart).toBe("2026-10-26");
  });

  it("handles completely empty slices", async () => {
    const user = await createDemoUser();
    const res = await runTool(user.id, TOOL.weeklyReport);
    expect(res.ok).toBe(true);
    const s = await getAutopilot(user.id);
    const r = s.intel.reports[0];
    expect(r.metrics).toMatchObject({ reach: 0, messages: 0, orders: 0, adSpendInr: 0, revenueInr: 0, gbpViews: 0 });
    expect(r.headline).toMatch(/quiet week/i);
    expect(r.wins.length).toBeGreaterThan(0);
    expect(r.learnings.length).toBeGreaterThan(0);
    expect(r.nextWeekPlan.some((p) => /upload/i.test(p))).toBe(true);
    expect(r.sentToWhatsAppAt).toBeDefined(); // notifyOnWhatsApp is on by default
    expect(s.core.activity.find((a) => a.kind === "report")?.href).toBe("/reports");
  });

  it("aggregates every slice for this week only", async () => {
    const user = await createDemoUser();
    const { startMs } = weekBounds(SUNDAY);
    const inWeek = (d: number) => new Date(startMs + d * DAY + 5 * 3_600_000).toISOString();
    const lastWeek = new Date(startMs - 2 * DAY).toISOString();
    const metrics = (reach: number) => ({ reach, likes: reach / 10, comments: 1, saves: 0, shares: 0, updatedAt: inWeek(6) });

    await updateAutopilot(user.id, (s) => {
      addCampaign(s, { name: "Diwali Gift Box ₹599", occasion: "Diwali", startDate: "2026-10-20", endDate: "2026-11-08", status: "active", angle: "gift boxes", offer: "₹599" });
      addPost(s, { channels: ["instagram"], kind: "reel", caption: "Diwali box reel", hashtags: [], mediaIds: [], status: "published", publishedAt: inWeek(1), metrics: metrics(2000) });
      addPost(s, { channels: ["instagram"], kind: "photo", caption: "Garam masala photo", hashtags: [], mediaIds: [], status: "published", publishedAt: inWeek(3), metrics: metrics(500) });
      addPost(s, { channels: ["instagram"], kind: "photo", caption: "old post", hashtags: [], mediaIds: [], status: "published", publishedAt: lastWeek, metrics: metrics(9999) });
      addPost(s, { channels: ["instagram"], kind: "photo", caption: "draft", hashtags: [], mediaIds: [], status: "draft" });
      s.crm.contacts = [
        { id: "c1", name: "Harpreet", stage: "customer", tags: [], source: "instagram", createdAt: inWeek(1), lastOrderAt: inWeek(2), totalOrders: 1, totalSpentInr: 599,
          messages: [{ id: "m1", at: inWeek(1), from: "customer", channel: "instagram_dm", text: "Price?" }, { id: "m2", at: inWeek(1), from: "agent", channel: "instagram_dm", text: "₹599" }] },
        { id: "c2", name: "Rohit", stage: "hot_lead", tags: [], source: "whatsapp", createdAt: inWeek(4), totalOrders: 0, totalSpentInr: 0,
          messages: [{ id: "m3", at: inWeek(4), from: "customer", channel: "whatsapp", text: "Delivery to Delhi?" }] },
        { id: "c3", name: "Old customer", stage: "repeat", tags: [], source: "offline", createdAt: lastWeek, lastOrderAt: lastWeek, totalOrders: 3, totalSpentInr: 1200,
          messages: [{ id: "m4", at: lastWeek, from: "customer", channel: "whatsapp", text: "hi" }] },
      ];
      s.publishing.ads = [
        { id: "a1", postId: "x", dailyBudgetInr: 200, status: "active", audience: "Ludhiana 25-45", startedAt: inWeek(2), spendInr: 800, results: { reach: 3000, clicks: 90, messages: 6 } },
      ];
      const g = createProfile(user, new Date(startMs));
      g.stats = { views: 140 + 350, calls: 6 + 20, directions: 4 + 12, websiteClicks: 10, updatedAt: SUNDAY.toISOString() };
      g.reviews.unshift({ id: "r-new", author: "Ankit", rating: 5, text: "Great", at: inWeek(5), reply: "Thanks" });
      s.intel.google = g;
    });

    await runTool(user.id, TOOL.weeklyReport);
    const r = (await getAutopilot(user.id)).intel.reports[0];
    expect(r.metrics).toMatchObject({
      postsPublished: 2,
      reach: 2500,
      messages: 2,
      newContacts: 2,
      hotLeads: 1,
      orders: 1,
      revenueInr: 599,
      adSpendInr: 800,
      adCapInr: 300 * 7,
      gbpViews: 350,
      gbpCalls: 20,
      newReviews: 1,
    });
    expect(r.topPosts?.[0].caption).toBe("Diwali box reel");
    expect(r.dailyReach?.[1].reach).toBe(2000);
    expect(r.headline).toBe("2,500 people saw Simran's Masale, 2 messaged you and 1 order came in (₹599) this week.");
    expect(r.learnings.join(" ")).toMatch(/Reels reached 4\.0×/);
    expect(r.nextWeekPlan[0]).toMatch(/Diwali Gift Box/);
    expect(r.wins.join(" ")).toMatch(/₹800 of your ₹2,100/);

    // Next week: ad spend and orders are deltas from this week's totals.
    vi.setSystemTime(new Date(SUNDAY.getTime() + 7 * DAY));
    await updateAutopilot(user.id, (s) => {
      s.publishing.ads[0].spendInr = 1500;
      s.crm.contacts[0].totalOrders = 3;
      s.crm.contacts[0].totalSpentInr = 1797;
    });
    await runTool(user.id, TOOL.weeklyReport);
    const r2 = (await getAutopilot(user.id)).intel.reports[0];
    expect(r2.metrics.adSpendInr).toBe(700);
    expect(r2.metrics.orders).toBe(2);
    expect(r2.metrics.revenueInr).toBe(1198);
    expect(r2.metrics.postsPublished).toBe(0);
  });
});
