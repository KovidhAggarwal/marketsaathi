import type { ActionResult } from "@/app/actions";
import type { Channel, ChannelPublishStatus, Post } from "@/lib/types/core";
import { ActionButton } from "@/components/ActionButton";

const LABEL: Record<Channel, string> = { instagram: "📸 Instagram", facebook: "👍 Facebook", google: "📍 Google", whatsapp: "💬 WhatsApp" };

const STATUS: Record<ChannelPublishStatus, { label: string; cls: string }> = {
  scheduled: { label: "Scheduled", cls: "bg-brand-soft text-brand" },
  queued: { label: "Posting…", cls: "bg-accent/20 text-foreground" },
  retrying: { label: "Retrying", cls: "bg-accent/30 text-foreground" },
  posted: { label: "Posted", cls: "bg-ok/15 text-ok" },
  failed: { label: "Failed", cls: "bg-red-100 text-red-700" },
};

export const hasPendingChannels = (posts: Post[]) =>
  posts.some((p) => Object.values(p.channelPublish ?? {}).some((c) => c && (c.status === "queued" || c.status === "retrying")));

/** One row per channel: status badge, when, why it failed, and Retry. */
export function ChannelStatuses({ post, retry }: { post: Post; retry?: (postId: string, channel: Channel) => Promise<ActionResult> }) {
  const ORDER: Channel[] = ["facebook", "instagram", "google", "whatsapp"]; // stored JSON doesn't keep key order
  const entries = ORDER.filter((c) => post.channelPublish?.[c]).map((c) => [c, post.channelPublish![c]] as const);
  if (!entries.length) return null;
  return (
    <ul className="space-y-1 rounded-lg border border-line p-2 text-xs" aria-label="Status on each channel">
      {entries.map(([c, st]) => {
        if (!st) return null;
        const b = STATUS[st.status];
        return (
          <li key={c} data-channel={c} data-status={st.status} className="flex flex-wrap items-center justify-between gap-1">
            <span className="font-medium">{LABEL[c]}</span>
            <span className="flex items-center gap-2">
              {st.status === "posted" && c === "whatsapp" && st.sent !== undefined && <span className="text-muted">{st.sent} sent</span>}
              {st.attempts && st.attempts > 1 && st.status !== "posted" ? <span className="text-muted">try {st.attempts}</span> : null}
              <span className={`whitespace-nowrap rounded-full px-2 py-0.5 font-semibold ${b.cls}`}>{b.label}</span>
            </span>
            {st.error && st.status !== "posted" && <p className="w-full text-red-700">{st.error}</p>}
            {st.status === "failed" && retry && (
              <ActionButton action={retry.bind(null, post.id, c)} variant="ghost" pendingText="Queueing…" className="w-full">
                Retry {LABEL[c].split(" ")[1]}
              </ActionButton>
            )}
          </li>
        );
      })}
    </ul>
  );
}
