// INTEL + LOCAL SEO + REPORTS SLICE: owned by the "intel" module.

export type Insight = {
  id: string;
  at: string;
  source: "festival" | "trend" | "competitor" | "news" | "performance" | "local_event" | "weather" | "sports" | "shopping";
  title: string;
  detail: string;
  relevance: "high" | "medium" | "low";
  suggestion?: string;
  url?: string;
  /** Stable dedupe key, e.g. "festival:Christmas:2026-12-25". Re-research refreshes, never duplicates. */
  key?: string;
  /** true = made-up example signal (no real search/competitor feed connected yet). UI shows a badge. */
  simulated?: boolean;
  /** ISO time after which the insight is stale and gets dropped on the next research run. */
  expiresAt?: string;
  /** YYYY-MM-DD the moment happens (festival day, match day, rainy day). Lets the Watchman sort "what's coming". */
  when?: string;
};

/** Night Watchman heartbeat: the always-on loop that keeps checking what's happening around the business. */
export type WatchState = {
  lastCheckAt?: string; // real time of the last check
  checks: number;
  /** Insight keys the owner was already pinged about (never ping twice). */
  alertedKeys: string[];
  /** Last live web search (costs money, so at most once a day). */
  lastSearchAt?: string;
};

// ---- seo-reports owns GoogleProfile and WeeklyReport (and their helper types below) ----

export type GbpReview = {
  id: string;
  author: string;
  rating: number; // 1-5
  text: string;
  at: string;
  language?: "en" | "hinglish";
  reply?: string; // published reply
  repliedAt?: string;
  draftReply?: string; // waiting for the owner's OK
  flagged?: boolean; // low rating: owner should call/WhatsApp the customer
  ownerSkipped?: boolean; // owner declined the drafted reply: don't redraft
};

export type GbpPost = {
  id: string;
  kind: "offer" | "update";
  title: string;
  text: string;
  offer?: string;
  campaignId?: string;
  status: "awaiting_approval" | "published" | "rejected";
  createdAt: string;
  publishedAt?: string;
  ownerNote?: string;
};

export type GbpSpecialHours = { date: string; label: string; hours: string };

export type GbpStats = { views: number; calls: number; directions: number; websiteClicks: number; updatedAt: string };

export type GoogleProfile = {
  simulated: boolean; // true until a real Google Business Profile is connected
  name: string;
  category: string;
  city: string;
  phone?: string;
  website?: string;
  hours: string;
  description: string;
  attributes: string[]; // e.g. "Home delivery", "Women-owned"
  photoCount: number;
  specialHours: GbpSpecialHours[];
  posts: GbpPost[]; // newest first
  lastPostAt?: string;
  rating: number;
  reviewCount: number;
  reviews: GbpReview[]; // newest first
  lastReviewCheckAt?: string;
  pausedUntil?: string; // owner said no to a profile update: don't propose fixes again before this
  stats: GbpStats; // running totals since the profile was connected
  createdAt: string;
};

export type WeeklyReportMetrics = {
  reach: number;
  messages: number;
  orders: number;
  adSpendInr: number;
  newContacts: number;
  revenueInr: number;
  postsPublished: number;
  likes: number;
  hotLeads: number;
  adCapInr: number; // daily cap x 7: the most the agent was allowed to spend
  adMonthlyCapInr: number;
  gbpViews: number;
  gbpCalls: number;
  gbpDirections: number;
  newReviews: number;
  avgRating: number;
};

/** Running totals at report time, so next week's report can work out "this week" deltas. */
export type WeeklyReportTotals = {
  adSpendInr: number;
  orders: number;
  revenueInr: number;
  gbpViews: number;
  gbpCalls: number;
  gbpDirections: number;
};

export type WeeklyReport = {
  id: string;
  weekStart: string; // YYYY-MM-DD (Monday, IST)
  weekEnd?: string; // YYYY-MM-DD (Sunday, IST)
  createdAt: string;
  headline: string;
  metrics: WeeklyReportMetrics;
  totals?: WeeklyReportTotals;
  topPosts?: { id: string; caption: string; reach: number }[];
  dailyReach?: { day: string; reach: number }[]; // Mon..Sun
  wins: string[];
  learnings: string[];
  nextWeekPlan: string[];
  source?: "mock" | "live";
  sentToWhatsAppAt?: string;
};

export type IntelSlice = {
  insights: Insight[];
  google: GoogleProfile | null;
  reports: WeeklyReport[];
  watch: WatchState;
};

export function defaultIntelSlice(): IntelSlice {
  return { insights: [], google: null, reports: [], watch: { checks: 0, alertedKeys: [] } };
}
