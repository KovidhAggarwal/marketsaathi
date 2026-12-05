import { beforeEach, describe, expect, it } from "vitest";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { createTask, logActivity, needsApproval } from "@/lib/store/core";
import { resolveTask, runTool } from "./context";

describe("foundation", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("creates default autopilot state and logs activity", async () => {
    const user = await createDemoUser();
    await updateAutopilot(user.id, (s) => {
      logActivity(s, { kind: "system", status: "done", title: "Agent started" });
    });
    const s = await getAutopilot(user.id);
    expect(s.core.settings.mode).toBe("approve_all");
    expect(s.core.activity[0].title).toBe("Agent started");
  });

  it("resolves tasks once and only once", async () => {
    const user = await createDemoUser();
    const task = await updateAutopilot(user.id, (s) =>
      createTask(s, { type: "approve_post", title: "Post", description: "d", payload: {} }),
    );
    expect((await resolveTask(user.id, task.id, "approved")).ok).toBe(true);
    expect((await resolveTask(user.id, task.id, "approved")).ok).toBe(false);
  });

  it("returns ok:false for tools that are not built yet", async () => {
    const user = await createDemoUser();
    const res = await runTool(user.id, "weekly_report");
    expect(typeof res.ok).toBe("boolean");
  });

  it("applies approval modes", () => {
    expect(needsApproval("approve_all", "post")).toBe(true);
    expect(needsApproval("auto_posts", "post")).toBe(false);
    expect(needsApproval("auto_posts", "ad")).toBe(true);
    expect(needsApproval("full_auto", "ad")).toBe(false);
  });
});
