import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { addCampaign, pendingTasks } from "@/lib/store/core";
import { resolveTask, runTool } from "../context";
import { TOOL } from "../contract";
import type { AutopilotMode } from "@/lib/types/core";
import { completeness, createProfile } from "@/lib/seo/profile";
import { mockReply } from "@/lib/seo/replies";
import { simulateNewReviews } from "@/lib/seo/reviews";
import type { User } from "@/lib/db";

const NOW = new Date("2026-10-22T06:30:00Z"); // Thursday, noon IST, ~2 weeks before Diwali 2026

async function setup(mode: AutopilotMode, withCampaign = true) {
  const user = await createDemoUser();
  await updateAutopilot(user.id, (s) => {
    s.core.settings.mode = mode;
    if (withCampaign) {
      addCampaign(s, {
        name: "Diwali Gift Box ₹599",
        occasion: "Diwali",
        startDate: "2026-10-20",
        endDate: "2026-11-08",
        status: "active",
        angle: "Homemade masala gift boxes for family and office",
        offer: "Gift box of 4 masalas for ₹599",
      });
    }
  });
  return user;
}

describe("seo: update_google_profile", () => {
  beforeEach(() => {
    useTempDb();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  it("asks the owner in approve_all mode, then publishes on approval", async () => {
    const user = await setup("approve_all");
    const res = await runTool(user.id, TOOL.updateGoogleProfile);
    expect(res.ok).toBe(true);

    let s = await getAutopilot(user.id);
    const tasks = pendingTasks(s, "approve_gbp_update");
    expect(tasks).toHaveLength(1);
    expect(s.intel.google?.posts[0].status).toBe("awaiting_approval");
    expect(s.intel.google?.specialHours).toHaveLength(0);
    const before = completeness(s.intel.google!, s, NOW).score;

    // A second run doesn't create a duplicate task.
    await runTool(user.id, TOOL.updateGoogleProfile);
    expect(pendingTasks(await getAutopilot(user.id), "approve_gbp_update")).toHaveLength(1);

    const done = await resolveTask(user.id, tasks[0].id, "approved");
    expect(done.ok).toBe(true);
    s = await getAutopilot(user.id);
    const g = s.intel.google!;
    expect(g.posts[0].status).toBe("published");
    expect(g.lastPostAt).toBeDefined();
    expect(g.specialHours.map((h) => h.date)).toEqual(["2026-11-06", "2026-11-07", "2026-11-08"]);
    expect(g.description.length).toBeGreaterThan(80);
    expect(g.attributes.length).toBeGreaterThanOrEqual(3);
    expect(s.core.posts.some((p) => p.kind === "gbp_update" && p.status === "published")).toBe(true);
    expect(completeness(g, s, NOW).score).toBeGreaterThan(before);
    expect(s.core.activity[0].href).toBe("/local-seo");
  });

  it.each(["auto_posts", "full_auto"] as const)("publishes straight away in %s mode", async (mode) => {
    const user = await setup(mode);
    await runTool(user.id, TOOL.updateGoogleProfile);
    const s = await getAutopilot(user.id);
    expect(pendingTasks(s, "approve_gbp_update")).toHaveLength(0);
    expect(s.intel.google?.posts[0].status).toBe("published");
    expect(s.intel.google?.specialHours.length).toBe(3);

    const again = await runTool(user.id, TOOL.updateGoogleProfile);
    expect(again.summary).toMatch(/up to date/);
    expect((await getAutopilot(user.id)).intel.google?.posts).toHaveLength(1);
  });

  it("redrafts after a rejection with a note, but not after a plain no", async () => {
    const user = await setup("approve_all");
    await runTool(user.id, TOOL.updateGoogleProfile);
    let task = pendingTasks(await getAutopilot(user.id), "approve_gbp_update")[0];
    await resolveTask(user.id, task.id, "rejected", { ownerNote: "Mention free delivery in Ludhiana" });
    let s = await getAutopilot(user.id);
    expect(s.intel.google?.posts[0].status).toBe("rejected");

    await runTool(user.id, TOOL.updateGoogleProfile);
    s = await getAutopilot(user.id);
    task = pendingTasks(s, "approve_gbp_update")[0];
    expect(task).toBeDefined();
    expect(s.intel.google?.posts[0].status).toBe("awaiting_approval");

    await resolveTask(user.id, task.id, "rejected");
    await runTool(user.id, TOOL.updateGoogleProfile);
    s = await getAutopilot(user.id);
    expect(pendingTasks(s, "approve_gbp_update")).toHaveLength(0);
  });

  it("only fills profile fields when there is no active campaign", async () => {
    const user = await setup("full_auto", false);
    const res = await runTool(user.id, TOOL.updateGoogleProfile);
    expect(res.summary).toMatch(/filled/);
    const g = (await getAutopilot(user.id)).intel.google!;
    expect(g.posts).toHaveLength(0);
    expect(g.description).toContain("Simran's Masale");
  });
});

describe("seo: reply_to_reviews", () => {
  beforeEach(() => {
    useTempDb();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  async function addLowReview(userId: string) {
    await runTool(userId, TOOL.updateGoogleProfile); // creates the profile
    await updateAutopilot(userId, (s) => {
      s.intel.google!.reviews.unshift({
        id: "rv-low",
        author: "Manpreet Singh",
        rating: 2,
        language: "hinglish",
        text: "Order 3 din late aaya aur ek jar ka dhakkan dheela tha.",
        at: NOW.toISOString(),
      });
    });
  }

  it("drafts replies for approval in approve_all mode", async () => {
    const user = await setup("approve_all", false);
    await addLowReview(user.id);
    // clear the profile-update task so we only look at replies
    const pt = pendingTasks(await getAutopilot(user.id), "approve_gbp_update")[0];
    if (pt) await resolveTask(user.id, pt.id, "approved");

    await runTool(user.id, TOOL.replyToReviews);
    let s = await getAutopilot(user.id);
    const task = pendingTasks(s, "approve_gbp_update").find((t) => t.payload.kind === "review_replies")!;
    expect(task).toBeDefined();
    expect(s.intel.google!.reviews.every((r) => !r.reply)).toBe(true);
    expect(s.intel.google!.reviews.find((r) => r.id === "rv-low")?.flagged).toBe(true);

    // Running again doesn't double-draft.
    await runTool(user.id, TOOL.replyToReviews);
    expect(pendingTasks(await getAutopilot(user.id), "approve_gbp_update")).toHaveLength(1);

    await resolveTask(user.id, task.id, "approved");
    s = await getAutopilot(user.id);
    expect(s.intel.google!.reviews.every((r) => !!r.reply)).toBe(true);
  });

  it("replies on its own in auto modes; low ratings get apology + WhatsApp and a flag", async () => {
    const user = await setup("auto_posts", false);
    await addLowReview(user.id);
    const res = await runTool(user.id, TOOL.replyToReviews);
    expect(res.summary).toMatch(/1 flagged/);
    const s = await getAutopilot(user.id);
    const low = s.intel.google!.reviews.find((r) => r.id === "rv-low")!;
    expect(low.reply).toMatch(/WhatsApp/);
    expect(low.reply).toMatch(/maafi/i);
    expect(low.flagged).toBe(true);
    expect(s.intel.google!.reviews.every((r) => !!r.reply)).toBe(true);
    expect(s.core.activity.some((a) => a.title.includes("2★") && a.title.includes("call"))).toBe(true);
  });
});

describe("seo: simulation", () => {
  const user = { id: "u1", chosenName: "Simran's Masale", onboarding: { ownerName: "Simran Kaur", businessName: "Simran's Masale", category: "Spices", city: "Ludhiana", product: "masala", story: "" } } as unknown as User;

  it("reviews are mostly 4–5 stars and deterministic", () => {
    const a = createProfile(user, NOW);
    const b = createProfile(user, NOW);
    const later = new Date(NOW.getTime() + 20 * 86_400_000);
    const ra = simulateNewReviews(a, user.id, later);
    const rb = simulateNewReviews(b, user.id, later);
    expect(ra.map((r) => r.id)).toEqual(rb.map((r) => r.id));
    expect(ra.length).toBeGreaterThan(4);
    const happy = a.reviews.filter((r) => r.rating >= 4).length;
    expect(happy / a.reviews.length).toBeGreaterThan(0.7);
    expect(a.reviewCount).toBe(a.reviews.length);
  });

  it("replies are specific, in the reviewer's language, and never argue", () => {
    const en = mockReply({ id: "1", author: "Neha Arora", rating: 4, language: "en", text: "Lovely fresh spices, slightly pricey but worth it.", at: "" }, user);
    expect(en).toMatch(/Neha/);
    expect(en).toMatch(/small batches/);
    const hi = mockReply({ id: "2", author: "Gurpreet Sandhu", rating: 5, language: "hinglish", text: "Diwali gift box sab rishtedaaron ko diya", at: "" }, user);
    expect(hi).toMatch(/ji/);
    expect(hi).toMatch(/gift box/);
    const bad = mockReply({ id: "3", author: "Jasleen Bedi", rating: 3, language: "en", text: "I got the wrong pack size", at: "" }, user);
    expect(bad).toMatch(/sorry/i);
    expect(bad).toMatch(/WhatsApp/);
    expect(bad).not.toMatch(/actually|your fault|you should have/i);
  });
});
