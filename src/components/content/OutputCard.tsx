import { mediaUrl, type MediaAsset } from "@/lib/types/content";
import type { Post } from "@/lib/types/core";

const STATUS: Record<Post["status"], { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-black/5 text-muted" },
  awaiting_approval: { label: "Waiting for your OK", cls: "bg-accent/15 text-foreground" },
  scheduled: { label: "Scheduled", cls: "bg-brand-soft text-brand" },
  published: { label: "Posted ✓", cls: "bg-ok/10 text-ok" },
  rejected: { label: "Not used", cls: "bg-black/5 text-muted" },
  failed: { label: "Failed", cls: "bg-red-50 text-red-700" },
};

/** Preview of a post image or Reel the agent made, with caption and status. */
export function OutputCard({ asset, post }: { asset: MediaAsset; post?: Post }) {
  const src = mediaUrl(asset.id);
  const status = post ? STATUS[post.status] : undefined;
  const isReel = asset.kind === "reel_out";
  return (
    <article className="card flex flex-col overflow-hidden">
      <div className={`bg-black ${isReel ? "aspect-[9/16]" : "aspect-[4/5]"}`}>
        {isReel ? (
          <video src={src} controls playsInline preload="metadata" className="h-full w-full object-contain" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="Post made from your photo" className="h-full w-full object-cover" loading="lazy" />
        )}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-muted">
            {isReel ? `🎬 Reel · ${Math.round(asset.durationSec ?? 0)}s` : "📷 Post"}
          </span>
          {status && <span className={`rounded-full px-2 py-0.5 font-medium ${status.cls}`}>{status.label}</span>}
        </div>
        {post && (
          <>
            <p className="mt-2 line-clamp-4 flex-1 whitespace-pre-line text-sm">{post.caption}</p>
            <p className="mt-2 line-clamp-2 text-xs text-brand">{post.hashtags.join(" ")}</p>
            {post.scheduledFor && (
              <p className="mt-2 text-xs text-muted">
                ⏰{" "}
                {new Date(post.scheduledFor).toLocaleString("en-IN", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </p>
            )}
          </>
        )}
        <a href={`${src}?download`} className="mt-3 text-xs font-semibold text-brand">
          Download ↓
        </a>
      </div>
    </article>
  );
}
