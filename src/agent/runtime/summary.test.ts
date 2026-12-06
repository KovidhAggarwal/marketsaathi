import { beforeEach, describe, expect, it } from "vitest";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { addCampaign } from "@/lib/store/core";
import { businessSummary, stateSummary } from "./summary";

describe("planner prompt summaries", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("describes the business and current state in plain lines", async () => {
    const user = await createDemoUser();
    await updateAutopilot(user.id, (s) => {
      addCampaign(s, {
        name: "Diwali Gift Box ₹599",
        startDate: "2026-10-20",
        endDate: "2026-11-08",
        status: "active",
        angle: "gift hampers",
        offer: "₹599 box",
      });
    });
    expect(businessSummary(user)).toContain("Simran's Masale");
    const text = stateSummary(await getAutopilot(user.id));
    expect(text).toContain("Active campaign: Diwali Gift Box ₹599");
    expect(text).toContain("Autopilot mode: approve_all");
    expect(text).toContain("₹300/day");
  });
});
