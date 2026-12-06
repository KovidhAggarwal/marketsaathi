import type { ActivityKind, ActivityStatus, AutopilotMode, TaskType } from "@/lib/types/core";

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

export const KIND_STYLE: Record<ActivityKind, { icon: string; label: string; cls: string }> = {
  research: { icon: "🔎", label: "Research", cls: "bg-sky-100 text-sky-800" },
  idea: { icon: "💡", label: "Idea", cls: "bg-amber-100 text-amber-800" },
  content: { icon: "📸", label: "Content", cls: "bg-fuchsia-100 text-fuchsia-800" },
  post: { icon: "📢", label: "Post", cls: "bg-orange-100 text-orange-800" },
  reply: { icon: "💬", label: "Reply", cls: "bg-emerald-100 text-emerald-800" },
  seo: { icon: "📍", label: "Google", cls: "bg-lime-100 text-lime-800" },
  crm: { icon: "🤝", label: "Customers", cls: "bg-teal-100 text-teal-800" },
  ads: { icon: "💸", label: "Ads", cls: "bg-rose-100 text-rose-800" },
  report: { icon: "📊", label: "Report", cls: "bg-indigo-100 text-indigo-800" },
  system: { icon: "🤖", label: "Agent", cls: "bg-stone-100 text-stone-700" },
};

export const STATUS_STYLE: Record<ActivityStatus, { icon: string; label: string; cls: string }> = {
  done: { icon: "✓", label: "Done", cls: "bg-ok text-white" },
  running: { icon: "", label: "Working", cls: "bg-brand text-white" },
  waiting: { icon: "✋", label: "Needs you", cls: "bg-accent text-white" },
  failed: { icon: "!", label: "Problem", cls: "bg-red-600 text-white" },
};

export const MODE_BADGE: Record<AutopilotMode, { label: string; cls: string }> = {
  approve_all: { label: "Ask me first", cls: "bg-brand-soft text-brand" },
  auto_posts: { label: "Auto posts", cls: "bg-amber-100 text-amber-800" },
  full_auto: { label: "Full autopilot", cls: "bg-emerald-100 text-emerald-800" },
};

export const TASK_LABEL: Record<TaskType, { icon: string; label: string }> = {
  choose_campaign: { icon: "💡", label: "Pick a campaign" },
  upload_media: { icon: "📸", label: "Photos & clips needed" },
  approve_post: { icon: "📢", label: "Approve a post" },
  approve_ad: { icon: "💸", label: "Approve an ad" },
  approve_reply: { icon: "💬", label: "Approve a reply" },
  approve_broadcast: { icon: "📣", label: "Approve a WhatsApp message" },
  approve_gbp_update: { icon: "📍", label: "Approve a Google update" },
};
