import { sql } from "drizzle-orm";
import { db, rows } from "../db/client";
import type { PlanId } from "../db";
import type { JobType } from "./queue";

// Per-plan monthly AI cost budgets, and what each job is expected to cost in LIVE mode.
// Mock mode records the same estimates (so the load test can project real costs) but never blocks.
// The estimates are deliberately rough; replace them with measured averages from usage_monthly once
// live traffic exists. Assumptions are written next to each number and in docs/SCALE.md.

/**
 * Estimated live cost per job, in paise (₹1 = 100 paise; $1 = ₹85).
 * Prices (Dec 2026): Haiku 5.5 $0.10 in / $0.50 out per 1M tokens; Sonnet 5.5 $2 / $10;
 * web search assumed $10 per 1,000 searches (check current pricing before launch).
 */
export const JOB_COST_PAISE: Record<JobType, number> = {
  // City Scout, live: ≤6 web searches ($0.06) + Sonnet over the results (~20k in, ~6k out ≈ $0.10)
  // + one Haiku structuring call (~$0.005) ≈ $0.17 ≈ ₹14 per city per DAY, shared by every business
  // in the city (≈250 per town at 10 lakh / 4,000 towns => ~6 paise per business per day).
  scout_city: 1400,
  // Watchman check: personalising city signals is a DB filter (no AI).
  wake_business: 0,
  // Daily routine: ~4 Haiku calls (~3k in / 1k out each ≈ $0.003) + on average 0.3 Sonnet calls per
  // day for campaign ideas / weekly report (~6k in / 3k out ≈ $0.042 each) ≈ $0.016 ≈ ₹1.4.
  daily_routine: 140,
  run_now: 140,
  fast_forward: 140, // per simulated day
  render_media: 0, // sharp/ffmpeg on our own CPU
  publish: 0, // API calls to Meta/Google are free
  inbound: 5, // one Haiku reply draft (~2k in / 300 out ≈ $0.0004)
  refresh_tokens: 0, // Graph API token calls are free
  owner_action: 50, // one tool run (average); owners pay for clicks with credits
};

/** Monthly AI budget per business by plan (paise). Override with BUDGET_<PLAN>_PAISE. */
export function planBudgetPaise(plan: PlanId | string): number {
  const env = Number(process.env[`BUDGET_${String(plan).toUpperCase()}_PAISE`]);
  if (Number.isFinite(env) && env > 0) return env;
  switch (plan) {
    case "growth":
      return 15_000; // ₹150 of a ₹999 plan
    case "starter":
      return 8_000; // ₹80 of a ₹499 plan
    default:
      return 1_000; // ₹10: free plans get the shared city signals and a few routines
  }
}

/** Budgets block background jobs only in live mode (or when BUDGET_ENFORCE=1). */
export function budgetsEnforced() {
  return process.env.BUDGET_ENFORCE === "1" || (process.env.AI_MODE === "live" && process.env.BUDGET_ENFORCE !== "0");
}

export const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);

export async function recordUsage(businessId: string, costPaise: number, aiCalls = 0, month = monthKey()) {
  await (await db()).execute(sql`
    INSERT INTO usage_monthly (business_id, month, jobs, ai_calls, cost_paise)
    VALUES (${businessId}, ${month}, 1, ${aiCalls}, ${Math.round(costPaise)})
    ON CONFLICT (business_id, month) DO UPDATE SET
      jobs = usage_monthly.jobs + 1,
      ai_calls = usage_monthly.ai_calls + EXCLUDED.ai_calls,
      cost_paise = usage_monthly.cost_paise + EXCLUDED.cost_paise`);
}

export async function budgetLeft(businessId: string, month = monthKey()): Promise<{ spent: number; budget: number; left: number }> {
  const r = await rows<{ plan: string; spent: string | number | null }>(sql`
    SELECT b.plan, u.cost_paise AS spent FROM businesses b
    LEFT JOIN usage_monthly u ON u.business_id = b.id AND u.month = ${month}
    WHERE b.id = ${businessId}`);
  const plan = r[0]?.plan ?? "free";
  const spent = Number(r[0]?.spent ?? 0);
  const budget = planBudgetPaise(plan);
  return { spent, budget, left: budget - spent };
}

/** Owner clicks are paid with credits and always run; background jobs stop at the plan budget. */
export const BUDGETED: JobType[] = ["wake_business", "daily_routine"];
