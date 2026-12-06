import Link from "next/link";
import type { Channel, Post, PostStatus } from "@/lib/types/core";
import type { AdStatus } from "@/lib/types/publishing";
import { formatIst } from "@/connectors/ist";
import { PostPreview } from "./PostPreview";

const POST_BADGE: Record<PostStatus, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-line/60 text-muted" },
  awaiting_approval: { label: "Needs your OK", cls: "bg-accent/20 text-foreground" },
  scheduled: { label: "Scheduled", cls: "bg-brand-soft text-brand" },
  published: { label: "Posted", cls: "bg-ok/15 text-ok" },
  rejected: { label: "Not posting", cls: "bg-line/60 text-muted" },
  failed: { label: "Failed", cls: "bg-red-100 text-red-700" },
};

const AD_BADGE: Record<AdStatus, { label: string; cls: string }> = {
  awaiting_approval: { label: "Needs your OK", cls: "bg-accent/20 text-foreground" },
  active: { label: "Running", cls: "bg-ok/15 text-ok" },
  paused: { label: "Paused", cls: "bg-line/60 text-muted" },
  completed: { label: "Finished", cls: "bg-brand-soft text-brand" },
  rejected: { label: "Not started", cls: "bg-line/60 text-muted" },
};

const CH: Record<Channel, string> = { instagram: "📸 Instagram", facebook: "👍 Facebook", google: "📍 Google", whatsapp: "💬 WhatsApp" };

export function Badge({ status, ad }: { status: string; ad?: boolean }) {
  const b = ad ? AD_BADGE[status as AdStatus] : POST_BADGE[status as PostStatus];
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${b.cls}`}>{b.label}</span>;
}

export function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="card p-4 text-center">
      <p className="text-2xl font-bold text-brand">{typeof value === "number" ? value.toLocaleString("en-IN") : value}</p>
      <p className="text-xs text-muted">{label}</p>
      {hint && <p className="mt-1 text-[11px] text-muted">{hint}</p>}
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
          <span className="text-muted"> of ₹{cap.toLocaleString("en-IN")} cap</span>
        </span>
      </div>
      <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-line/60" role="meter" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className={`h-full rounded-full ${pct >= 100 ? "bg-red-600" : pct >= 80 ? "bg-accent" : "bg-ok"}`} style={{ width: `${pct}%` }} />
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
      {!post.channelPublish && <p className="text-xs text-muted">{post.channels.map((c) => CH[c]).join(" · ")}</p>}
      {post.origin === "owner" && <p className="text-[11px] text-muted">✍️ Written by you</p>}
      {m && (
        <dl className="grid grid-cols-5 gap-1 rounded-lg bg-brand-soft/60 p-2 text-center text-xs">
          {(
            [
              ["Reach", m.reach],
              ["❤️", m.likes],
              ["💬", m.comments],
              ["🔖", m.saves],
              ["↗️", m.shares],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dt className="text-muted">{k}</dt>
              <dd className="font-semibold">{v.toLocaleString("en-IN")}</dd>
            </div>
          ))}
        </dl>
      )}
      {post.status === "awaiting_approval" && (
        <Link href="/approvals" className="text-sm font-semibold text-brand underline">
          Approve or change →
        </Link>
      )}
      {note && <p className="rounded-lg bg-accent/10 p-2 text-xs">You asked: &ldquo;{note}&rdquo;</p>}
      {children}
    </article>
  );
}
