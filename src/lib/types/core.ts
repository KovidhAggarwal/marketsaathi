// CORE SLICE: owned by the foundation. Every module may read it and write
// activity / tasks / posts / campaigns ONLY through the helpers in src/lib/store/core.ts.

export type AutopilotMode = "approve_all" | "auto_posts" | "full_auto";

export type AutopilotSettings = {
  mode: AutopilotMode;
  paused: boolean;
  adDailyMaxInr: number; // hard cap: the agent can never spend more per day
  adMonthlyMaxInr: number;
  notifyOnWhatsApp: boolean;
};

export type ActivityKind =
  | "research"
  | "idea"
  | "content"
  | "post"
  | "reply"
  | "seo"
  | "crm"
  | "ads"
  | "report"
  | "system";

export type ActivityStatus = "done" | "running" | "waiting" | "failed";

export type ActivityEvent = {
  id: string;
  at: string; // ISO time on the SIMULATED clock
  kind: ActivityKind;
  status: ActivityStatus;
  title: string;
  detail?: string;
  taskId?: string; // links to an approval task
  href?: string; // in-app link for "View"
};

/**
 * Approval task types and the module that RESOLVES them (owns the handler).
 * Creating a task is allowed from any module.
 */
export type TaskType =
  | "choose_campaign" // intel
  | "upload_media" // content
  | "approve_post" // publishing
  | "approve_ad" // ads
  | "approve_reply" // crm
  | "approve_broadcast" // crm
  | "approve_gbp_update"; // seo

export type TaskOption = {
  id: string;
  label: string;
  detail?: string;
  previewUrl?: string;
};

export type TaskStatus = "pending" | "approved" | "rejected" | "chosen" | "done" | "expired";

export type ApprovalTask = {
  id: string;
  createdAt: string;
  type: TaskType;
  title: string;
  description: string;
  options?: TaskOption[]; // present => owner picks one
  payload: Record<string, unknown>; // module-specific data for the handler
  status: TaskStatus;
  resolvedAt?: string;
  choiceId?: string;
  ownerNote?: string; // "change something" text from the owner
};

export type CampaignStatus = "proposed" | "active" | "completed" | "cancelled";

export type Campaign = {
  id: string;
  name: string; // e.g. "Diwali Gift Box ₹599"
  occasion?: string; // e.g. "Diwali"
  startDate: string; // YYYY-MM-DD
  endDate: string;
  status: CampaignStatus;
  angle: string;
  offer?: string;
  createdAt: string;
};

export type Channel = "instagram" | "facebook" | "google" | "whatsapp";
export type PostKind = "photo" | "carousel" | "reel" | "story" | "gbp_update";
export type PostStatus =
  | "draft"
  | "awaiting_approval"
  | "scheduled"
  | "published"
  | "rejected"
  | "failed";

export type PostMetrics = {
  reach: number;
  likes: number;
  comments: number;
  saves: number;
  shares: number;
  updatedAt: string;
};

export type Post = {
  id: string;
  campaignId?: string;
  channels: Channel[];
  kind: PostKind;
  caption: string;
  hashtags: string[];
  mediaIds: string[]; // content slice MediaAsset ids (processed output)
  scheduledFor?: string; // ISO
  status: PostStatus;
  createdAt: string;
  publishedAt?: string;
  externalIds?: Partial<Record<Channel, string>>;
  metrics?: PostMetrics;
  /** Who made it. "owner" = written in the composer (publishes without approval). Absent = agent. */
  origin?: "owner" | "agent";
  /** Per-channel caption tweaks from the composer (falls back to caption + hashtags). */
  captions?: Partial<Record<Channel, string>>;
  /** Composer posts: one status per channel; each channel is its own `publish` job. */
  channelPublish?: Partial<Record<Channel, ChannelPublish>>;
};

export type ChannelPublishStatus = "scheduled" | "queued" | "retrying" | "posted" | "failed";

export type ChannelPublish = {
  status: ChannelPublishStatus;
  externalId?: string;
  error?: string;
  attempts?: number;
  /** Last change (ISO, agent clock). */
  at?: string;
  /** WhatsApp broadcast: how many opted-in customers got it. */
  sent?: number;
};

export type CoreSlice = {
  settings: AutopilotSettings;
  clockOffsetDays: number; // demo fast-forward; real time + offset = agent "now"
  lastRunAt?: string;
  activity: ActivityEvent[]; // newest first
  tasks: ApprovalTask[]; // newest first
  campaigns: Campaign[];
  posts: Post[];
};

export function defaultCoreSlice(): CoreSlice {
  return {
    settings: {
      mode: "approve_all",
      paused: false,
      adDailyMaxInr: 300,
      adMonthlyMaxInr: 6000,
      notifyOnWhatsApp: true,
    },
    clockOffsetDays: 0,
    activity: [],
    tasks: [],
    campaigns: [],
    posts: [],
  };
}
