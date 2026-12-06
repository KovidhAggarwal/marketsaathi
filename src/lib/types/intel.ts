// INTEL + LOCAL SEO + REPORTS SLICE: owned by the "intel" module.

export type Insight = {
  id: string;
  at: string;
  source: "festival" | "trend" | "competitor" | "news" | "performance";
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
};

export type GoogleProfile = {
  hours: string;
  description: string;
  lastPostAt?: string;
  rating: number;
  reviewCount: number;
  reviews: { id: string; author: string; rating: number; text: string; at: string; reply?: string }[];
};

export type WeeklyReport = {
  id: string;
  weekStart: string; // YYYY-MM-DD
  createdAt: string;
  headline: string;
  metrics: { reach: number; messages: number; orders: number; adSpendInr: number; newContacts: number };
  wins: string[];
  learnings: string[];
  nextWeekPlan: string[];
};

export type IntelSlice = {
  insights: Insight[];
  google: GoogleProfile | null;
  reports: WeeklyReport[];
};

export function defaultIntelSlice(): IntelSlice {
  return { insights: [], google: null, reports: [] };
}
