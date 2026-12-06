import { activeCampaignRow, countTasks, getCoreHeader, listActivity } from "@/lib/store/queries";
import { hasActiveJob } from "@/lib/jobs/queue";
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

/**
 * Everything the live feed page shows; also served by GET /api/agent/feed for polling (every few
 * seconds per open tab), so it uses indexed row-level reads instead of loading the whole state.
 */
export async function getFeed(userId: string, limit = 60): Promise<FeedData> {
  const [head, activity, pendingCount, campaign, jobRunning] = await Promise.all([
    getCoreHeader(userId),
    listActivity(userId, limit),
    countTasks(userId, "pending"),
    activeCampaignRow(userId),
    hasActiveJob(userId, ["run_now", "daily_routine", "fast_forward"]),
  ]);
  return {
    activity,
    running: isAgentRunning(userId) || jobRunning,
    lastRunAt: head.lastRunAt,
    now: new Date(Date.now() + head.clockOffsetDays * 86_400_000).toISOString(),
    clockOffsetDays: head.clockOffsetDays,
    pendingCount,
    settings: head.settings,
    campaign,
  };
}
