import { TOOL, type ToolName } from "../contract";
import { runTool } from "../context";
import { getAutopilot } from "@/lib/store/autopilot";
import { activeCampaign, agentNow, pendingTasks } from "@/lib/store/core";
import type { AutopilotState } from "@/lib/types/autopilot";
import { summarizeSteps, toStep, type AgentRuntime, type RunReport, type RunStep, type ToolRunner } from "./types";

const IST_OFFSET_MS = 5.5 * 3_600_000;

/** Day of week (0 = Sunday) in India, so "Sunday report" doesn't depend on the server's timezone. */
export function istDayOfWeek(d: Date): number {
  return new Date(d.getTime() + IST_OFFSET_MS).getUTCDay();
}

/**
 * Free, deterministic daily routine. Calls each module's tools in a sensible order;
 * a tool that isn't built yet (ok:false) is simply skipped.
 */
export class MockRuntime implements AgentRuntime {
  readonly name = "mock" as const;

  constructor(
    private readonly runner: ToolRunner = runTool,
    private readonly readState: (userId: string) => Promise<AutopilotState> = getAutopilot,
  ) {}

  async run(userId: string): Promise<RunReport> {
    const steps: RunStep[] = [];
    const call = async (name: ToolName, input: unknown = {}) => {
      let res;
      try {
        res = await this.runner(userId, name, input);
      } catch (err) {
        res = { ok: false, summary: `${name} failed: ${err instanceof Error ? err.message : String(err)}` };
      }
      steps.push(toStep(name, res));
      return res;
    };

    // 1. Look around: festivals, trends, competitors.
    await call(TOOL.researchTrends);

    // 2. Only suggest new campaigns when nothing is running and the owner isn't already choosing.
    let state = await this.readState(userId);
    if (!activeCampaign(state) && pendingTasks(state, "choose_campaign").length === 0) {
      await call(TOOL.proposeCampaigns);
    }

    // 3. Posts: schedule drafts, publish what's due, refresh numbers.
    await call(TOOL.schedulePosts);
    await call(TOOL.publishDuePosts);
    await call(TOOL.collectMetrics);

    // 4. Ads: boost only while a campaign is live; always keep running ads healthy.
    state = await this.readState(userId);
    const campaign = activeCampaign(state);
    if (campaign) await call(TOOL.boostBestPost);
    await call(TOOL.optimizeAds);

    // 5. Customers.
    await call(TOOL.processInbox);
    await call(TOOL.runFollowUps);

    // 6. Google profile + reviews.
    if (campaign) await call(TOOL.updateGoogleProfile);
    await call(TOOL.replyToReviews);

    // 7. Sunday summary.
    if (istDayOfWeek(agentNow(state)) === 0) await call(TOOL.weeklyReport);

    return { runtime: this.name, steps, summary: summarizeSteps(steps) };
  }
}
