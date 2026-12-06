import { beforeEach, describe, expect, it } from "vitest";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { updateAutopilot } from "@/lib/store/autopilot";
import { addCampaign, createTask } from "@/lib/store/core";
import type { ToolName, ToolResult } from "../contract";
import { MockRuntime, istDayOfWeek } from "./mock";
import type { ToolRunner } from "./types";

function stubRunner(results: Partial<Record<ToolName, ToolResult | Error>> = {}) {
  const calls: ToolName[] = [];
  const run: ToolRunner = async (_userId, name) => {
    calls.push(name);
    const r = results[name];
    if (r instanceof Error) throw r;
    return r ?? { ok: true, summary: `${name} done` };
  };
  return { calls, run };
}

/** Days to add to today's clock to land on (or off) a Sunday in India. */
function offsetFor(sunday: boolean) {
  const toSunday = (7 - istDayOfWeek(new Date())) % 7;
  return sunday ? toSunday : toSunday + 1;
}

async function setOffset(userId: string, days: number) {
  await updateAutopilot(userId, (s) => {
    s.core.clockOffsetDays = days;
  });
}

describe("MockRuntime", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("runs the full routine in order when nothing is active (weekday)", async () => {
    const user = await createDemoUser();
    await setOffset(user.id, offsetFor(false));
    const { calls, run } = stubRunner();
    const report = await new MockRuntime(run).run(user.id);
    expect(calls).toEqual([
      "research_trends",
      "propose_campaigns",
      "schedule_posts",
      "publish_due_posts",
      "collect_metrics",
      "optimize_ads",
      "process_inbox",
      "run_follow_ups",
      "reply_to_reviews",
    ]);
    expect(report.steps.every((s) => s.ok)).toBe(true);
    expect(report.summary).toBe("Did 9 jobs");
  });

  it("with an active campaign: no new proposals, boosts + Google update; weekly report on Sunday", async () => {
    const user = await createDemoUser();
    await updateAutopilot(user.id, (s) => {
      addCampaign(s, {
        name: "Diwali Gift Box ₹599",
        occasion: "Diwali",
        startDate: "2026-10-20",
        endDate: "2026-11-08",
        status: "active",
        angle: "Homemade masala gift hampers",
      });
    });
    await setOffset(user.id, offsetFor(true));
    const { calls, run } = stubRunner();
    await new MockRuntime(run).run(user.id);
    expect(calls).not.toContain("propose_campaigns");
    expect(calls.indexOf("collect_metrics")).toBeLessThan(calls.indexOf("boost_best_post"));
    expect(calls.indexOf("boost_best_post")).toBeLessThan(calls.indexOf("optimize_ads"));
    expect(calls).toContain("update_google_profile");
    expect(calls[calls.length - 1]).toBe("weekly_report");
  });

  it("doesn't propose campaigns while the owner is still choosing", async () => {
    const user = await createDemoUser();
    await updateAutopilot(user.id, (s) => {
      createTask(s, {
        type: "choose_campaign",
        title: "Pick a Diwali campaign",
        description: "3 ideas",
        payload: {},
        options: [{ id: "a", label: "Gift box" }],
      });
    });
    const { calls, run } = stubRunner();
    await new MockRuntime(run).run(user.id);
    expect(calls[0]).toBe("research_trends");
    expect(calls).not.toContain("propose_campaigns");
  });

  it("re-reads state mid-run: a campaign created by propose_campaigns enables boosting the same day", async () => {
    const user = await createDemoUser();
    const calls: ToolName[] = [];
    const run: ToolRunner = async (userId, name) => {
      calls.push(name);
      if (name === "propose_campaigns") {
        await updateAutopilot(userId, (s) => {
          addCampaign(s, { name: "Auto pick", startDate: "2026-10-20", endDate: "2026-11-08", status: "active", angle: "x" });
        });
      }
      return { ok: true, summary: "ok" };
    };
    await new MockRuntime(run).run(user.id);
    expect(calls).toContain("boost_best_post");
  });

  it("keeps going when tools are missing, fail or throw", async () => {
    const user = await createDemoUser();
    await setOffset(user.id, offsetFor(false));
    const { calls, run } = stubRunner({
      research_trends: { ok: false, summary: "Tool research_trends is not available yet." },
      schedule_posts: { ok: false, summary: "schedule_posts failed: no drafts" },
      process_inbox: new Error("boom"),
    });
    const report = await new MockRuntime(run).run(user.id);
    expect(calls).toHaveLength(9);
    expect(report.steps.find((s) => s.tool === "research_trends")?.skipped).toBe(true);
    expect(report.steps.find((s) => s.tool === "schedule_posts")).toMatchObject({ ok: false, skipped: false });
    expect(report.steps.find((s) => s.tool === "process_inbox")?.summary).toContain("boom");
    expect(report.summary).toBe("Did 6 jobs, 1 not set up yet, 2 had a problem");
  });

  it("works against the real registry (unbuilt tools degrade to skipped)", async () => {
    const user = await createDemoUser();
    const report = await new MockRuntime().run(user.id);
    expect(report.steps.length).toBeGreaterThan(5);
    for (const s of report.steps) expect(typeof s.summary).toBe("string");
  });
});
