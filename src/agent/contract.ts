import type { z } from "zod";
import type { AutopilotState } from "@/lib/types/autopilot";
import type { ApprovalTask } from "@/lib/types/core";
import type { User } from "@/lib/db";

/**
 * THE AGENT CONTRACT. Every module plugs into the agent through this file.
 * Do not change it in a module branch; propose changes in your session report instead.
 */

export type AgentContext = {
  userId: string;
  user: User; // business profile, brand kit, onboarding answers
  mode: "mock" | "live"; // mock = free scripted behaviour, live = real AI / APIs
  /** Snapshot taken when the tool started. Re-read via update() for fresh data. */
  state: AutopilotState;
  /** Agent "now" (real time + demo fast-forward). Use this, never new Date(), for agent logic. */
  now: Date;
  /**
   * Atomic write. Keep the callback FAST and synchronous-ish: do AI calls,
   * image/video processing and network calls BEFORE calling update(), never inside it.
   */
  update<T>(fn: (state: AutopilotState) => T): Promise<T>;
  /**
   * Run another module's tool by name (e.g. an approval handler kicking off the next step).
   * Never import another module's tool file directly. Returns ok:false if that tool isn't built yet.
   */
  call(name: ToolName, input?: unknown): Promise<ToolResult>;
};

export type ToolResult = {
  ok: boolean;
  summary: string; // one line, shown in run logs and fed back to the live AI planner
  data?: unknown;
};

export type AgentTool<I extends z.ZodType = z.ZodType> = {
  name: ToolName;
  module: ModuleName;
  /** Plain-English description: the live Claude planner reads this to decide when to call it. */
  description: string;
  input: I;
  run(ctx: AgentContext, input: z.infer<I>): Promise<ToolResult>;
};

/** Called when the owner resolves an approval task of a type this module owns. */
export type ApprovalHandler = (ctx: AgentContext, task: ApprovalTask) => Promise<ToolResult>;

export type ModuleName = "core" | "content" | "publishing" | "ads" | "crm" | "intel" | "seo" | "reports";

/**
 * Tool names are fixed up front so the orchestrator (agent core) can call tools
 * that other modules are building in parallel. Owner module in comments.
 */
export const TOOL = {
  // intel
  researchTrends: "research_trends", // scan festivals/trends/competitors -> insights
  proposeCampaigns: "propose_campaigns", // 3 campaign options -> choose_campaign task
  // content
  requestMedia: "request_media", // ask owner for photos/clips for a campaign -> upload_media task
  createPostFromPhoto: "create_post_from_photo", // owner photo -> branded image + caption -> draft Post
  editReelFromClips: "edit_reel_from_clips", // owner clips -> edited 9:16 Reel + caption -> draft Post
  // publishing
  schedulePosts: "schedule_posts", // draft posts -> approve_post tasks or scheduled (per mode)
  publishDuePosts: "publish_due_posts", // publish scheduled posts whose time has come
  collectMetrics: "collect_metrics", // refresh reach/likes/etc. on published posts
  // ads
  boostBestPost: "boost_best_post", // pick best post, propose/launch ad within budget caps
  optimizeAds: "optimize_ads", // pause losers, shift budget, never exceed caps
  // crm
  processInbox: "process_inbox", // read new DMs/comments/WhatsApp, reply or draft replies, tag hot leads
  runFollowUps: "run_follow_ups", // follow up on silent leads, reorder reminders
  broadcastOffer: "broadcast_offer", // campaign offer to past customers on WhatsApp
  requestReviews: "request_reviews", // ask recent buyers for reviews/photos
  // seo
  updateGoogleProfile: "update_google_profile", // GBP post/hours/offer for current campaign
  replyToReviews: "reply_to_reviews", // reply to new Google reviews
  // reports
  weeklyReport: "weekly_report", // weekly summary + next week plan
} as const;

export type ToolName = (typeof TOOL)[keyof typeof TOOL];

/** Which module resolves which approval task type. */
export const TASK_OWNER: Record<ApprovalTask["type"], ModuleName> = {
  choose_campaign: "intel",
  upload_media: "content",
  approve_post: "publishing",
  approve_ad: "ads",
  approve_reply: "crm",
  approve_broadcast: "crm",
  approve_gbp_update: "seo",
};

/** Shape every module tool file exports. */
export type ModuleExports = {
  tools: AgentTool[];
  approvalHandlers: Partial<Record<ApprovalTask["type"], ApprovalHandler>>;
};
