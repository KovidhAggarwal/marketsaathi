// PUBLISHING + ADS + CONNECTIONS SLICE: owned by the "publishing" module.
// Other modules may READ this slice (e.g. reports reads ad spend); only publishing writes it.

export type ConnectionKey = "instagram" | "facebook" | "whatsapp" | "google" | "metaAds";

export type Connection = {
  key: ConnectionKey;
  status: "connected" | "disconnected" | "error";
  handle?: string; // e.g. @simransmasale
  connectedAt?: string;
  simulated: boolean; // true until real OAuth is approved and configured
};

export type AdStatus = "awaiting_approval" | "active" | "paused" | "completed" | "rejected";

export type AdTargeting = {
  city: string; // e.g. Ludhiana
  radiusKm: number; // e.g. 15
  ageMin: number;
  ageMax: number;
  interests: string[];
};

export type Ad = {
  id: string;
  postId: string;
  dailyBudgetInr: number; // never above settings.adDailyMaxInr when created/approved
  status: AdStatus;
  audience: string; // plain-language summary, e.g. "Ludhiana +15 km · ages 25–55"
  startedAt?: string;
  spendInr: number; // total spent so far (sum of spendByDay)
  results: { reach: number; clicks: number; messages: number };
  // --- added by the publishing module (all optional so older saved state still loads) ---
  createdAt?: string;
  campaignId?: string;
  targeting?: AdTargeting;
  plannedDays?: number; // how long the boost runs
  endsAt?: string; // ISO; startedAt + plannedDays
  /** INR spent per India (IST) calendar day, "YYYY-MM-DD" -> INR. Used to enforce the caps. */
  spendByDay?: Record<string, number>;
  /** Spend has been accrued up to this simulated time. */
  accruedThrough?: string;
  pausedReason?: string; // plain-language reason shown to the owner
  externalId?: string; // Meta ad id (simulated ids start with "sim_")
  ownerNote?: string;
};

/** "Change something" notes the owner left on a post; the post stays a draft until handled. */
export type PostNote = {
  postId: string;
  note: string;
  at: string;
  open: boolean; // true = the post should not be auto-scheduled again yet
};

/** Setup coach progress (Connections page): what the owner told us they have or did. */
export type CoachStepId = "fb_account" | "page" | "instagram" | "whatsapp_app" | "ads_payment" | "connect_meta" | "connect_whatsapp";
export type CoachAnswer = "have" | "done" | "skip";
export type SetupProgress = {
  lang: "en" | "hi";
  answers: Partial<Record<CoachStepId, CoachAnswer>>;
  /** Owner wants the agent to run ads (makes the ad checks required). */
  wantsAds?: boolean;
};

export type PublishingSlice = {
  connections: Connection[];
  ads: Ad[];
  postNotes?: PostNote[];
  setup?: SetupProgress;
};

export function defaultPublishingSlice(): PublishingSlice {
  return { connections: [], ads: [], postNotes: [] };
}
