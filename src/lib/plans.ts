import type { PlanId } from "./db";

export const PLANS: Record<
  PlanId,
  { name: string; priceInr: number; monthlyCredits: number; perks: string[] }
> = {
  free: {
    name: "Free",
    priceInr: 0,
    monthlyCredits: 50,
    perks: ["Brand profile", "1 brand kit", "Playbook explorer", "Setup guides"],
  },
  starter: {
    name: "Starter",
    priceInr: 499,
    monthlyCredits: 250,
    perks: ["Everything in Free", "Monthly content calendars", "Regenerate kits"],
  },
  growth: {
    name: "Growth",
    priceInr: 999,
    monthlyCredits: 500,
    perks: ["Everything in Starter", "New category research", "Priority support"],
  },
};

// What each AI action costs the user. Keep the most expensive action
// cheap enough that a user who burns every credit still leaves you a margin.
export const COSTS = {
  brandProfile: 0, // free: the onboarding hook
  brandKit: 10,
  calendar: 20,
  playbookNewCategory: 15, // first time anyone researches a category
  playbookCached: 0, // already researched: costs nothing to show again
  coachMessage: 1, // one Marketing Coach reply (lessons themselves are free)
} as const;

export type CostKey = keyof typeof COSTS;

export const TOP_UP = { priceInr: 199, credits: 100 };
