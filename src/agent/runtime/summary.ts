import type { User } from "@/lib/db";
import type { AutopilotState } from "@/lib/types/autopilot";
import type { AutopilotMode } from "@/lib/types/core";
import { activeCampaign, agentNow, pendingTasks } from "@/lib/store/core";

export const MODE_LABEL: Record<AutopilotMode, string> = {
  approve_all: "Ask me first",
  auto_posts: "Auto posts",
  full_auto: "Full autopilot",
};

export const MODE_EXPLAIN: Record<AutopilotMode, string> = {
  approve_all: "The agent prepares everything, but nothing goes out until you tap Approve.",
  auto_posts:
    "Posts, replies and Google updates go out on their own. Ads and WhatsApp broadcasts still wait for your OK.",
  full_auto: "The agent does everything by itself, always inside your ad budget limits. You can still watch every step.",
};

/** Short business profile for the live planner. */
export function businessSummary(user: User): string {
  const o = user.onboarding;
  const lines = [
    `Business: ${user.chosenName || o.businessName} (${o.category}) in ${o.city}`,
    `Owner: ${o.ownerName}`,
    `Sells: ${o.product}, price range ${o.priceRange}`,
    `Customers: ${o.targetCustomer}`,
    `Language: ${o.language}`,
  ];
  if (user.profile) lines.push(`Positioning: ${JSON.stringify(user.profile).slice(0, 600)}`);
  return lines.join("\n");
}

/** Compact snapshot of what's going on, so the planner can decide what to do today. */
export function stateSummary(state: AutopilotState): string {
  const c = state.core;
  const now = agentNow(state);
  const campaign = activeCampaign(state);
  const pending = pendingTasks(state);
  const byStatus = (s: string) => c.posts.filter((p) => p.status === s).length;
  const pendingTypes = [...new Set(pending.map((t) => t.type))];
  return [
    `Today (agent clock): ${now.toISOString().slice(0, 10)}, ${now.toLocaleDateString("en-IN", { weekday: "long", timeZone: "Asia/Kolkata" })}`,
    `Autopilot mode: ${c.settings.mode} (${MODE_EXPLAIN[c.settings.mode]})`,
    `Ad caps: ₹${c.settings.adDailyMaxInr}/day, ₹${c.settings.adMonthlyMaxInr}/month`,
    campaign
      ? `Active campaign: ${campaign.name} (${campaign.startDate} to ${campaign.endDate})${campaign.offer ? `, offer: ${campaign.offer}` : ""}`
      : "Active campaign: none",
    `Posts: ${byStatus("draft")} draft, ${byStatus("awaiting_approval")} awaiting approval, ${byStatus("scheduled")} scheduled, ${byStatus("published")} published`,
    `Waiting on the owner: ${pending.length} request(s)${pendingTypes.length ? ` (${pendingTypes.join(", ")})` : ""}`,
    `Last run: ${c.lastRunAt ?? "never"}`,
  ].join("\n");
}
