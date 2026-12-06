import type { ActivityKind, ActivityStatus, AutopilotMode, TaskType } from "@/lib/types/core";
import type { IconName } from "@/components/ui/Icon";

// Deterministic formatting (same output on server and browser, always India time).
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function ist(iso: string) {
  return new Date(new Date(iso).getTime() + 5.5 * 3_600_000);
}

/** "Sun 25 Oct" */
export function formatDay(iso: string): string {
  const d = ist(iso);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "4:05 pm" */
export function formatTime(iso: string): string {
  const d = ist(iso);
  const h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, "0");
  return `${h % 12 || 12}:${m} ${h < 12 ? "am" : "pm"}`;
}

// Visual style per activity kind. `ic` is the line icon used in the app; `icon` (emoji) stays for plain-text
// places like WhatsApp messages. Colours are deliberately quiet: one neutral chip, the icon carries meaning.
export const KIND_STYLE: Record<ActivityKind, { icon: string; ic: IconName; label: string; cls: string }> = {
  research: { icon: "🔎", ic: "search", label: "Research", cls: "badge" },
  idea: { icon: "💡", ic: "bulb", label: "Idea", cls: "badge" },
  content: { icon: "📸", ic: "camera", label: "Content", cls: "badge" },
  post: { icon: "📢", ic: "megaphone", label: "Post", cls: "badge" },
  reply: { icon: "💬", ic: "chat", label: "Reply", cls: "badge" },
  seo: { icon: "📍", ic: "pin", label: "Google", cls: "badge" },
  crm: { icon: "🤝", ic: "users", label: "Customers", cls: "badge" },
  ads: { icon: "💸", ic: "rupee", label: "Ads", cls: "badge" },
  report: { icon: "📊", ic: "chart", label: "Report", cls: "badge" },
  system: { icon: "🤖", ic: "sparkle", label: "Agent", cls: "badge" },
};

export const STATUS_STYLE: Record<ActivityStatus, { icon: string; label: string; cls: string }> = {
  done: { icon: "✓", label: "Done", cls: "bg-ok-soft text-ok" },
  running: { icon: "", label: "Working", cls: "bg-brand-soft text-brand" },
  waiting: { icon: "✋", label: "Needs you", cls: "bg-accent-soft text-accent" },
  failed: { icon: "!", label: "Problem", cls: "bg-danger-soft text-danger" },
};

export const MODE_BADGE: Record<AutopilotMode, { label: string; cls: string }> = {
  approve_all: { label: "Ask me first", cls: "badge badge-brand" },
  auto_posts: { label: "Auto posts", cls: "badge badge-warn" },
  full_auto: { label: "Full autopilot", cls: "badge badge-ok" },
};

export const TASK_LABEL: Record<TaskType, { icon: string; ic: IconName; label: string }> = {
  choose_campaign: { icon: "💡", ic: "bulb", label: "Pick a campaign" },
  upload_media: { icon: "📸", ic: "camera", label: "Photos & clips needed" },
  approve_post: { icon: "📢", ic: "megaphone", label: "Approve a post" },
  approve_ad: { icon: "💸", ic: "rupee", label: "Approve an ad" },
  approve_reply: { icon: "💬", ic: "chat", label: "Approve a reply" },
  approve_broadcast: { icon: "📣", ic: "whatsapp", label: "Approve a WhatsApp message" },
  approve_gbp_update: { icon: "📍", ic: "pin", label: "Approve a Google update" },
};
