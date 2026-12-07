import type { ActionResult } from "@/app/actions";
import type { Channel, ChannelPublishStatus, Post } from "@/lib/types/core";
import { ActionButton } from "@/components/ActionButton";
import { Icon } from "@/components/ui/Icon";
import { CHANNEL_ICON, CHANNEL_LABEL } from "./channel-icons";

const STATUS: Record<ChannelPublishStatus, { label: string; cls: string }> = {
  scheduled: { label: "Scheduled", cls: "badge-brand" },
  queued: { label: "Posting…", cls: "badge-warn" },
  retrying: { label: "Retrying", cls: "badge-warn" },
  posted: { label: "Posted", cls: "badge-ok" },
  failed: { label: "Failed", cls: "badge-danger" },
};

export const hasPendingChannels = (posts: Post[]) =>
  posts.some((p) => Object.values(p.channelPublish ?? {}).some((c) => c && (c.status === "queued" || c.status === "retrying")));

/** One row per channel: status badge, when, why it failed, and Retry. */
export function ChannelStatuses({ post, retry }: { post: Post; retry?: (postId: string, channel: Channel) => Promise<ActionResult> }) {
  const ORDER: Channel[] = ["facebook", "instagram", "google", "whatsapp"]; // stored JSON doesn't keep key order
  const entries = ORDER.filter((c) => post.channelPublish?.[c]).map((c) => [c, post.channelPublish![c]] as const);
  if (!entries.length) return null;
  return (
    <ul className="space-y-1.5 rounded-lg bg-surface-2/60 p-2.5 text-xs" aria-label="Status on each channel">
      {entries.map(([c, st]) => {
        if (!st) return null;
        const b = STATUS[st.status];
        return (
          <li key={c} data-channel={c} data-status={st.status} className="flex flex-wrap items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink-2">
              <Icon name={CHANNEL_ICON[c]} size={13} className="text-subtle" /> {CHANNEL_LABEL[c]}
            </span>
            <span className="flex items-center gap-2">
              {st.status === "posted" && c === "whatsapp" && st.sent !== undefined && <span className="text-muted">{st.sent} sent</span>}
              {st.attempts && st.attempts > 1 && st.status !== "posted" ? <span className="tabular text-muted">try {st.attempts}</span> : null}
              <span className={`badge ${b.cls}`}>{b.label}</span>
            </span>
            {st.error && st.status !== "posted" && <p className="w-full text-danger">{st.error}</p>}
            {st.status === "failed" && retry && (
              <ActionButton action={retry.bind(null, post.id, c)} variant="ghost" pendingText="Queueing…" className="w-full">
                Retry {CHANNEL_LABEL[c]}
              </ActionButton>
            )}
          </li>
        );
      })}
    </ul>
  );
}
