import { mediaUrl, type MediaAsset } from "@/lib/types/content";
import type { Post } from "@/lib/types/core";
import { Icon } from "@/components/ui/Icon";

const STATUS: Record<Post["status"], { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "badge" },
  awaiting_approval: { label: "Waiting for your OK", cls: "badge badge-warn" },
  scheduled: { label: "Scheduled", cls: "badge badge-brand" },
  published: { label: "Posted", cls: "badge badge-ok" },
  rejected: { label: "Not used", cls: "badge badge-outline" },
  failed: { label: "Failed", cls: "badge badge-danger" },
};

/** Preview of a post image or Reel the agent made, with caption and status. */
export function OutputCard({ asset, post }: { asset: MediaAsset; post?: Post }) {
  const src = mediaUrl(asset.id);
  const status = post ? STATUS[post.status] : undefined;
  const isReel = asset.kind === "reel_out";
  return (
    <article className="card card-hover flex flex-col overflow-hidden">
      <div className={`relative bg-foreground ${isReel ? "aspect-[9/16]" : "aspect-[4/5]"}`}>
        {isReel ? (
          <video src={src} controls playsInline preload="metadata" className="h-full w-full object-contain" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="Post made from your photo" className="h-full w-full object-cover" loading="lazy" />
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-muted">
            <Icon name={isReel ? "video" : "image"} size={14} />
            {isReel ? `Reel · ${Math.round(asset.durationSec ?? 0)}s` : "Post"}
          </span>
          {status && <span className={status.cls}>{status.label}</span>}
        </div>
        {post && (
          <>
            <p className="mt-2.5 line-clamp-4 flex-1 whitespace-pre-line text-sm leading-relaxed text-ink-2">{post.caption}</p>
            <p className="mt-2 line-clamp-2 text-xs text-brand">{post.hashtags.join(" ")}</p>
            {post.scheduledFor && (
              <p className="mt-2 inline-flex items-center gap-1 text-xs text-muted">
                <Icon name="clock" size={13} />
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
        <a href={`${src}?download`} className="btn btn-ghost btn-sm mt-4 self-start">
          <Icon name="upload" size={14} className="rotate-180" /> Download
        </a>
      </div>
    </article>
  );
}
