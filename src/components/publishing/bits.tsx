import Link from "next/link";
import type { Post, PostStatus } from "@/lib/types/core";
import type { AdStatus } from "@/lib/types/publishing";
import { formatIst } from "@/connectors/ist";
import { PostPreview } from "./PostPreview";
import { Icon } from "@/components/ui/Icon";
import { CHANNEL_ICON, CHANNEL_LABEL } from "./channel-icons";

const POST_BADGE: Record<PostStatus, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "" },
  awaiting_approval: { label: "Needs your OK", cls: "badge-warn" },
  scheduled: { label: "Scheduled", cls: "badge-brand" },
  published: { label: "Posted", cls: "badge-ok" },
  rejected: { label: "Not posting", cls: "badge-outline" },
  failed: { label: "Failed", cls: "badge-danger" },
};

const AD_BADGE: Record<AdStatus, { label: string; cls: string }> = {
  awaiting_approval: { label: "Needs your OK", cls: "badge-warn" },
  active: { label: "Running", cls: "badge-ok" },
  paused: { label: "Paused", cls: "" },
  completed: { label: "Finished", cls: "badge-brand" },
  rejected: { label: "Not started", cls: "badge-outline" },
};


export function Badge({ status, ad }: { status: string; ad?: boolean }) {
  const b = ad ? AD_BADGE[status as AdStatus] : POST_BADGE[status as PostStatus];
  return <span className={`badge ${b.cls}`}>{b.label}</span>;
}

export function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="card p-4 sm:p-5">
      <p className="text-[13px] font-medium text-muted">{label}</p>
      <p className="tabular mt-2 font-display text-[1.75rem] font-semibold leading-none text-foreground">
        {typeof value === "number" ? value.toLocaleString("en-IN") : value}
      </p>
      {hint && <p className="mt-1.5 text-xs text-subtle">{hint}</p>}
    </div>
  );
}

export function BudgetBar({ label, spent, cap }: { label: string; spent: number; cap: number }) {
  const pct = cap > 0 ? Math.min(100, (spent / cap) * 100) : 0;
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span>
          <b>₹{Math.round(spent).toLocaleString("en-IN")}</b>
          <span className="tabular text-muted"> of ₹{cap.toLocaleString("en-IN")} cap</span>
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2" role="meter" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className={`h-full rounded-full ${pct >= 100 ? "bg-danger" : pct >= 80 ? "bg-accent" : "bg-ok"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function PostCard({
  post,
  isVideo,
  note,
  children,
}: {
  post: Post;
  isVideo?: boolean;
  note?: string;
  children?: React.ReactNode;
}) {
  const m = post.metrics;
  return (
    <article id={`post-${post.id}`} className="card scroll-mt-6 flex flex-col gap-3 p-3 target:ring-2 target:ring-brand">
      <PostPreview mediaId={post.mediaIds[0]} kind={post.kind} isVideo={isVideo} caption={post.caption} />
      <div className="flex items-center justify-between gap-2">
        <Badge status={post.status} />
        <span className="text-xs text-muted">
          {post.status === "published" && post.publishedAt
            ? formatIst(post.publishedAt)
            : post.scheduledFor
              ? formatIst(post.scheduledFor)
              : "No time yet"}
        </span>
      </div>
      <p className="line-clamp-3 text-sm">{post.caption}</p>
      {!post.channelPublish && (
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          {post.channels.map((c) => (
            <span key={c} className="inline-flex items-center gap-1">
              <Icon name={CHANNEL_ICON[c]} size={13} /> {CHANNEL_LABEL[c]}
            </span>
          ))}
        </p>
      )}
      {post.origin === "owner" && (
        <p className="inline-flex items-center gap-1 text-[11px] text-muted">
          <Icon name="edit" size={12} /> Written by you
        </p>
      )}
      {m && (
        <dl className="grid grid-cols-5 gap-1 rounded-lg bg-surface-2 p-2 text-center text-xs">
          {(
            [
              ["Reach", "eye", m.reach],
              ["Likes", "heart", m.likes],
              ["Comments", "chat", m.comments],
              ["Saves", "flag", m.saves],
              ["Shares", "arrowUpRight", m.shares],
            ] as const
          ).map(([k, icon, v]) => (
            <div key={k} title={k}>
              <dt className="flex justify-center text-subtle">
                <Icon name={icon} size={13} aria-hidden />
                <span className="sr-only">{k}</span>
              </dt>
              <dd className="tabular font-semibold text-foreground">{v.toLocaleString("en-IN")}</dd>
            </div>
          ))}
        </dl>
      )}
      {post.status === "awaiting_approval" && (
        <Link href="/approvals" className="link inline-flex items-center gap-1 text-sm">
          Approve or change <Icon name="arrowRight" size={14} />
        </Link>
      )}
      {note && <p className="rounded-lg bg-accent-soft p-2 text-xs text-ink-2">You asked: &ldquo;{note}&rdquo;</p>}
      {children}
    </article>
  );
}
