import { getAutopilot } from "@/lib/store/autopilot";
import { activeCampaign, agentNow, pendingTasks } from "@/lib/store/core";
import type { ActivityEvent, AutopilotSettings, Campaign } from "@/lib/types/core";
import { isAgentRunning } from "../scheduler";

export type FeedData = {
  activity: ActivityEvent[];
  running: boolean;
  lastRunAt?: string;
  now: string; // agent (simulated) time
  clockOffsetDays: number;
  pendingCount: number;
  settings: AutopilotSettings;
  campaign: Campaign | null;
};

/** Everything the live feed page shows; also served by GET /api/agent/feed for polling. */
export async function getFeed(userId: string, limit = 60): Promise<FeedData> {
  const s = await getAutopilot(userId);
  return {
    activity: s.core.activity.slice(0, limit),
    running: isAgentRunning(userId),
    lastRunAt: s.core.lastRunAt,
    now: agentNow(s).toISOString(),
    clockOffsetDays: s.core.clockOffsetDays,
    pendingCount: pendingTasks(s).length,
    settings: s.core.settings,
    campaign: activeCampaign(s) ?? null,
  };
}
