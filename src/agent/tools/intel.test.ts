import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { addCampaign, pendingTasks } from "@/lib/store/core";
import { buildContext, resolveTask } from "../context";
import { TOOL, type AgentContext, type ToolName } from "../contract";
import type { ChooseCampaignPayload } from "@/lib/intel/campaigns";
import { mergeInsights, mockSignals } from "@/lib/intel/research";
import { intel, REPROPOSE_COOLDOWN_DAYS } from "./intel";

// Fixed simulated clock: 6 Dec 2026 -> Christmas in 19 days is the target festival.
const NOW = new Date("2026-12-06T10:00:00");
const DAY = 86_400_000;

const research = intel.tools.find((t) => t.name === TOOL.researchTrends)!;
const propose = intel.tools.find((t) => t.name === TOOL.proposeCampaigns)!;
const choose = intel.approvalHandlers.choose_campaign!;

async function ctxFor(userId: string, now = NOW, call?: AgentContext["call"]): Promise<AgentContext> {
  const base = await buildContext(userId);
  return { ...base, now, ...(call ? { call } : {}) };
}

/** Re-read state into a fresh ctx (tools read ctx.state snapshots). */
const fresh = (userId: string, now = NOW, call?: AgentContext["call"]) => ctxFor(userId, now, call);

describe("intel: research_trends", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("finds festival, trend, competitor and seasonal signals and logs them", async () => {
    const user = await createDemoUser();
    const res = await research.run(await fresh(user.id), {});
    expect(res.ok).toBe(true);

    const s = await getAutopilot(user.id);
    const sources = new Set(s.intel.insights.map((i) => i.source));
    // Not just festivals: the watchman's local moments, weather and matches come along too.
    for (const src of ["festival", "trend", "competitor", "shopping", "local_event", "weather", "sports"]) {
      expect(sources.has(src as never)).toBe(true);
    }
    expect(s.intel.insights.find((i) => i.source === "festival" && i.title.startsWith("Christmas in 19 days"))).toBeTruthy();
    expect(s.intel.insights.find((i) => i.source === "competitor")?.title).toContain("₹699");
    // Festival dates and calendar/season moments are real; made-up trends, competitors, weather and matches are flagged.
    for (const src of ["trend", "competitor", "weather", "sports"]) {
      expect(s.intel.insights.filter((i) => i.source === src).every((i) => i.simulated)).toBe(true);
    }
    expect(s.intel.insights.filter((i) => i.source === "festival").every((i) => i.simulated === false)).toBe(true);
    expect(s.core.activity[0].title).toMatch(/^Found \d+ things worth acting on$/);
    expect(s.core.activity[0].href).toBe("/insights");
  });

  it("dedupes by key: running twice refreshes instead of duplicating", async () => {
    const user = await createDemoUser();
    await research.run(await fresh(user.id), {});
    const first = (await getAutopilot(user.id)).intel.insights;
    await research.run(await fresh(user.id, new Date(NOW.getTime() + 3_600_000)), {});
    const second = (await getAutopilot(user.id)).intel.insights;

    expect(second.length).toBe(first.length);
    expect(new Set(second.map((i) => i.key)).size).toBe(second.length);
    expect(second.map((i) => i.id).sort()).toEqual(first.map((i) => i.id).sort());
    expect(second.every((i) => i.at === new Date(NOW.getTime() + 3_600_000).toISOString())).toBe(true);
  });

  it("drops expired insights", async () => {
    const user = await createDemoUser();
    await updateAutopilot(user.id, (s) => {
      s.intel.insights.push({
        id: "old",
        at: "2026-10-01T00:00:00.000Z",
        key: "festival:diwali:2026-11-08",
        source: "festival",
        title: "Diwali in 3 days",
        detail: "old",
        relevance: "high",
        expiresAt: "2026-11-09T00:00:00.000Z",
      });
    });
    const res = await research.run(await fresh(user.id), {});
    expect(res.summary).toContain("1 expired");
    expect((await getAutopilot(user.id)).intel.insights.find((i) => i.id === "old")).toBeUndefined();
  });

  it("mergeInsights ignores duplicate keys within one batch", () => {
    const user = { onboarding: { category: "Spices", product: "masala", city: "Ludhiana" } } as never;
    const drafts = mockSignals(user, NOW);
    const { insights } = mergeInsights([], [...drafts, ...drafts], NOW);
    expect(insights.length).toBe(drafts.length);
  });
});

describe("intel: propose_campaigns", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("creates one choose_campaign task with 3 distinct, complete options", async () => {
    const user = await createDemoUser();
    await research.run(await fresh(user.id), {});
    const res = await propose.run(await fresh(user.id), {});
    expect(res.ok).toBe(true);

    const s = await getAutopilot(user.id);
    const [task] = pendingTasks(s, "choose_campaign");
    expect(task).toBeTruthy();
    const p = task.payload as unknown as ChooseCampaignPayload;
    expect(p.options).toHaveLength(3);
    expect(new Set(p.options.map((o) => o.id)).size).toBe(3);
    expect(p.options.map((o) => o.name)).toEqual([
      "Christmas Gift Box ₹599",
      "Corporate Christmas hampers (bulk)",
      "Free 50g mini masala with every order",
    ]);
    for (const o of p.options) {
      expect(o.angle && o.offer && o.whyNow && o.effortNote).toBeTruthy();
      expect(o.startDate).toBe("2026-12-07");
      expect(o.endDate >= o.startDate).toBe(true);
    }
    expect(p.options[0].endDate).toBe("2026-12-25");
    expect(p.options[0].whyNow).toContain("₹699");
    expect(task.options?.map((o) => o.id)).toEqual(p.options.map((o) => o.id));
    expect(s.core.activity[0].title).toBe("Made 3 Christmas campaign ideas: pick one");
    expect(s.core.activity[0].taskId).toBe(task.id);
  });

  it("skips while ideas are pending", async () => {
    const user = await createDemoUser();
    await propose.run(await fresh(user.id), {});
    const again = await propose.run(await fresh(user.id), {});
    expect(again.summary).toMatch(/^Skipped/);
    expect(pendingTasks(await getAutopilot(user.id), "choose_campaign")).toHaveLength(1);
  });

  it("skips while a campaign is active", async () => {
    const user = await createDemoUser();
    await updateAutopilot(user.id, (s) =>
      addCampaign(s, { name: "Running", startDate: "2026-12-01", endDate: "2026-12-20", status: "active", angle: "x" }),
    );
    const res = await propose.run(await fresh(user.id), {});
    expect(res.summary).toMatch(/^Skipped.*already running/);
    expect(pendingTasks(await getAutopilot(user.id), "choose_campaign")).toHaveLength(0);
  });

  it("after a plain rejection: logs, waits for the cooldown, then proposes again", async () => {
    const user = await createDemoUser();
    await propose.run(await fresh(user.id), {});
    const [task] = pendingTasks(await getAutopilot(user.id), "choose_campaign");
    const res = await resolveTask(user.id, task.id, "rejected");
    expect(res.ok).toBe(true);
    const s = await getAutopilot(user.id);
    expect(s.core.activity[0].title).toBe("Okay, skipping these campaign ideas");
    expect(s.core.campaigns).toHaveLength(0);
    expect(pendingTasks(s, "choose_campaign")).toHaveLength(0);

    // resolvedAt is on the real clock; measure the cooldown from it.
    const resolvedAt = new Date(s.core.tasks[0].resolvedAt!).getTime();
    const soon = await propose.run(await fresh(user.id, new Date(resolvedAt + DAY)), {});
    expect(soon.summary).toMatch(/^Skipped/);
    const later = await propose.run(await fresh(user.id, new Date(resolvedAt + (REPROPOSE_COOLDOWN_DAYS + 1) * DAY)), {});
    expect(later.summary).toMatch(/^Proposed 3/);
  });

  it("full_auto picks the top idea and activates it without asking", async () => {
    const user = await createDemoUser();
    await updateAutopilot(user.id, (s) => {
      s.core.settings.mode = "full_auto";
    });
    const call = vi.fn<AgentContext["call"]>(async () => ({ ok: false, summary: "not built" }));
    const res = await propose.run(await fresh(user.id, NOW, call), {});
    expect(res.ok).toBe(true);
    const s = await getAutopilot(user.id);
    expect(s.core.campaigns[0]).toMatchObject({ name: "Christmas Gift Box ₹599", status: "active" });
    expect(pendingTasks(s, "choose_campaign")).toHaveLength(0);
    expect(call).toHaveBeenCalledWith(TOOL.requestMedia, { campaignId: s.core.campaigns[0].id });
  });
});

describe("intel: choose_campaign handler", () => {
  beforeEach(() => {
    useTempDb();
  });

  async function proposeAndGetTask(userId: string) {
    await propose.run(await fresh(userId), {});
    return pendingTasks(await getAutopilot(userId), "choose_campaign")[0];
  }

  it("chosen -> active campaign with dates/offer, logs, and calls request_media", async () => {
    const user = await createDemoUser();
    const task = await proposeAndGetTask(user.id);
    const call = vi.fn<(name: ToolName, input?: unknown) => ReturnType<AgentContext["call"]>>(async () => ({
      ok: true,
      summary: "Asked for 4 photos.",
    }));
    const resolved = { ...task, status: "chosen" as const, choiceId: "corporate-bulk" };
    const res = await choose(await fresh(user.id, NOW, call), resolved);

    expect(res.ok).toBe(true);
    const s = await getAutopilot(user.id);
    const c = s.core.campaigns[0];
    expect(c).toMatchObject({ name: "Corporate Christmas hampers (bulk)", status: "active", occasion: "Christmas", startDate: "2026-12-07", endDate: "2026-12-22" });
    expect(c.offer).toBeTruthy();
    expect(s.core.activity[0].title).toBe("Started campaign: Corporate Christmas hampers (bulk)");
    expect(call).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenCalledWith(TOOL.requestMedia, { campaignId: c.id });
    expect(res.summary).toContain("Asked for 4 photos.");
  });

  it("works end-to-end via resolveTask even when request_media is not built (ok:false tolerated)", async () => {
    const user = await createDemoUser();
    const task = await proposeAndGetTask(user.id);
    const res = await resolveTask(user.id, task.id, "chosen", { choiceId: "gift-box" });
    expect(res.ok).toBe(true);
    const s = await getAutopilot(user.id);
    expect(s.core.campaigns.filter((c) => c.status === "active")).toHaveLength(1);
    expect(s.core.campaigns.find((c) => c.status === "active")?.name).toBe("Christmas Gift Box ₹599");
  });

  it("never activates a second campaign", async () => {
    const user = await createDemoUser();
    const task = await proposeAndGetTask(user.id);
    await updateAutopilot(user.id, (s) =>
      addCampaign(s, { name: "Already", startDate: "2026-12-01", endDate: "2026-12-20", status: "active", angle: "x" }),
    );
    const call = vi.fn<AgentContext["call"]>();
    const res = await choose(await fresh(user.id, NOW, call), { ...task, status: "chosen", choiceId: "gift-box" });
    expect(res.ok).toBe(false);
    expect(call).not.toHaveBeenCalled();
    expect((await getAutopilot(user.id)).core.campaigns.filter((c) => c.status === "active")).toHaveLength(1);
  });

  it("ownerNote -> regenerates ideas that follow the note", async () => {
    const user = await createDemoUser();
    const task = await proposeAndGetTask(user.id);
    const res = await resolveTask(user.id, task.id, "rejected", { ownerNote: "Make it ₹499 and something with WhatsApp referral" });
    expect(res.ok).toBe(true);

    const s = await getAutopilot(user.id);
    const [next] = pendingTasks(s, "choose_campaign");
    expect(next).toBeTruthy();
    expect(next.id).not.toBe(task.id);
    const p = next.payload as unknown as ChooseCampaignPayload;
    expect(p.round).toBe(2);
    expect(p.ownerNote).toContain("₹499");
    expect(p.options).toHaveLength(3);
    expect(p.options.map((o) => o.id)).toContain("refer-friend");
    expect(p.options.find((o) => o.id === "gift-box")?.name).toBe("Christmas Gift Box ₹499");
    expect(p.options[0].whyNow).toMatch(/^You said:/);
    expect(s.core.campaigns).toHaveLength(0);
  });
});
