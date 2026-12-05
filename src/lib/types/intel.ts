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
