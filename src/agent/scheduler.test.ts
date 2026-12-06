import { beforeEach, describe, expect, it } from "vitest";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { createTask } from "@/lib/store/core";
import { resolveTask } from "./context";
import { fastForward, isAgentRunning, runAgentNow } from "./scheduler";
import { getFeed } from "./runtime/feed";
import type { AgentRuntime, RunReport } from "./runtime/types";

function fakeRuntime(opts: { delayMs?: number; fail?: boolean } = {}) {
  const runs: { userId: string; offset: number }[] = [];
  const rt: AgentRuntime = {
    name: "mock",
    async run(userId): Promise<RunReport> {
      runs.push({ userId, offset: (await getAutopilot(userId)).core.clockOffsetDays });
      if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
      if (opts.fail) throw new Error("planner crashed");
      return { runtime: "mock", steps: [], summary: "Did 0 jobs" };
    },
  };
  return { rt, runs };
}

describe("scheduler", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("runAgentNow logs start/finish, sets lastRunAt and clears the running spinner", async () => {
    const user = await createDemoUser();
    const { rt, runs } = fakeRuntime();
    const out = await runAgentNow(user.id, { runtime: rt });
    expect(out.ok).toBe(true);
    expect(runs).toHaveLength(1);
    const s = await getAutopilot(user.id);
    expect(s.core.lastRunAt).toBeTruthy();
    const titles = s.core.activity.map((a) => a.title);
    expect(titles[0]).toBe("Finished today's work");
    expect(titles).toContain("Started today's work");
    expect(s.core.activity.find((a) => a.title === "Started today's work")?.status).toBe("done");
    expect(isAgentRunning(user.id)).toBe(false);
  });

  it("refuses overlapping runs for the same user, but not for other users", async () => {
    const a = await createDemoUser();
    const b = await createDemoUser({ businessName: "Other Shop" });
    const { rt, runs } = fakeRuntime({ delayMs: 150 });
    const first = runAgentNow(a.id, { runtime: rt });
    await new Promise((r) => setTimeout(r, 20));
    expect(isAgentRunning(a.id)).toBe(true);
    const second = await runAgentNow(a.id, { runtime: rt });
    expect(second).toMatchObject({ ok: false, reason: "busy" });
    const other = await runAgentNow(b.id, { runtime: rt });
    expect(other.ok).toBe(true);
    expect((await first).ok).toBe(true);
    expect(runs.filter((r) => r.userId === a.id)).toHaveLength(1);
    // Guard released afterwards.
    expect((await runAgentNow(a.id, { runtime: rt })).ok).toBe(true);
  });

  it("does nothing while paused", async () => {
    const user = await createDemoUser();
    await updateAutopilot(user.id, (s) => {
      s.core.settings.paused = true;
    });
    const { rt, runs } = fakeRuntime();
    expect(await runAgentNow(user.id, { runtime: rt })).toMatchObject({ ok: false, reason: "paused" });
    expect((await fastForward(user.id, 3, { runtime: rt })).ok).toBe(false);
    expect(runs).toHaveLength(0);
    expect((await getAutopilot(user.id)).core.clockOffsetDays).toBe(0);
  });

  it("a crashing runtime is logged as failed and releases the guard", async () => {
    const user = await createDemoUser();
    const out = await runAgentNow(user.id, { runtime: fakeRuntime({ fail: true }).rt });
    expect(out).toMatchObject({ ok: false, reason: "error" });
    const s = await getAutopilot(user.id);
    expect(s.core.activity[0]).toMatchObject({ status: "failed", title: "Today's work stopped early" });
    expect(s.core.activity.find((a) => a.title === "Started today's work")?.status).toBe("failed");
    expect(isAgentRunning(user.id)).toBe(false);
  });

  it("fastForward advances the clock one day per run", async () => {
    const user = await createDemoUser();
    const before = new Date((await getFeed(user.id)).now).getTime();
    const { rt, runs } = fakeRuntime();
    const res = await fastForward(user.id, 7, { runtime: rt });
    expect(res).toMatchObject({ ok: true, days: 7 });
    expect(runs.map((r) => r.offset)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const feed = await getFeed(user.id);
    expect(feed.clockOffsetDays).toBe(7);
    const diffDays = (new Date(feed.now).getTime() - before) / 86_400_000;
    expect(Math.round(diffDays)).toBe(7);
  });

  it("fastForward clamps days and respects the overlap guard", async () => {
    const user = await createDemoUser();
    const { rt } = fakeRuntime({ delayMs: 100 });
    const running = runAgentNow(user.id, { runtime: rt });
    await new Promise((r) => setTimeout(r, 20));
    expect((await fastForward(user.id, 2, { runtime: rt })).ok).toBe(false);
    await running;
    const res = await fastForward(user.id, 999, { runtime: fakeRuntime().rt });
    expect(res.days).toBe(14);
  });
});

describe("approvals resolve flow", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("choosing an option stores the choice + note, moves it to history and updates the pending count", async () => {
    const user = await createDemoUser();
    const task = await updateAutopilot(user.id, (s) =>
      createTask(s, {
        type: "choose_campaign",
        title: "Pick your Diwali campaign",
        description: "Three ideas",
        payload: {},
        options: [
          { id: "box599", label: "Diwali Gift Box ₹599" },
          { id: "combo", label: "Pickle + masala combo" },
        ],
      }),
    );
    expect((await getFeed(user.id)).pendingCount).toBe(1);

    const res = await resolveTask(user.id, task.id, "chosen", { choiceId: "box599", ownerNote: "Add free delivery" });
    expect(res.ok).toBe(true);
    const s = await getAutopilot(user.id);
    const t = s.core.tasks.find((x) => x.id === task.id)!;
    expect(t).toMatchObject({ status: "chosen", choiceId: "box599", ownerNote: "Add free delivery" });
    expect(t.resolvedAt).toBeTruthy();
    // The answered task leaves the pending list. (The intel handler may queue a follow-up task,
    // e.g. upload_media or fresh ideas, so only check this task is gone.)
    const feed = await getFeed(user.id);
    expect(s.core.tasks.filter((x) => x.status === "pending").some((x) => x.id === task.id)).toBe(false);
    expect(feed.pendingCount).toBe(s.core.tasks.filter((x) => x.status === "pending").length);

    // Answering twice is refused.
    expect((await resolveTask(user.id, task.id, "rejected")).ok).toBe(false);
  });

  it("approve and reject work for yes/no tasks", async () => {
    const user = await createDemoUser();
    const [a, b] = await updateAutopilot(user.id, (s) => [
      createTask(s, { type: "approve_post", title: "Post 1", description: "", payload: {} }),
      createTask(s, { type: "approve_ad", title: "Ad 1", description: "", payload: {} }),
    ]);
    expect((await resolveTask(user.id, a.id, "approved")).ok).toBe(true);
    expect((await resolveTask(user.id, b.id, "rejected", { ownerNote: "Too expensive" })).ok).toBe(true);
    const tasks = (await getAutopilot(user.id)).core.tasks;
    expect(tasks.find((t) => t.id === a.id)?.status).toBe("approved");
    expect(tasks.find((t) => t.id === b.id)).toMatchObject({ status: "rejected", ownerNote: "Too expensive" });
  });
});
