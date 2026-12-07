"use client";

import { useState } from "react";
import type { CalendarPost } from "@/lib/schemas";
import { Icon, type IconName } from "@/components/ui/Icon";

const FORMAT_ICON: Record<CalendarPost["format"], IconName> = {
  Reel: "video",
  Carousel: "grid",
  Photo: "image",
  Story: "clock",
};

export function PostCard({ post }: { post: CalendarPost }) {
  const [copied, setCopied] = useState(false);
  const text = `${post.caption}\n\n${post.hashtags.join(" ")}`;
  const date = new Date(post.date + "T00:00:00").toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return (
    <article className={`card flex flex-col p-4 sm:p-5 ${post.festival ? "ring-1 ring-accent/50" : ""}`}>
      <div className="flex items-center justify-between text-xs">
        <span className="tabular font-medium text-muted">
          Day {post.day} · {date}
        </span>
        <span className="badge">
          <Icon name={FORMAT_ICON[post.format]} size={12} /> {post.format}
        </span>
      </div>
      {post.festival && (
        <p className="mt-2">
          <span className="badge badge-warn">
            <Icon name="sparkle" size={12} /> {post.festival}
          </span>
        </p>
      )}
      <p className="mt-2 font-semibold leading-snug text-foreground">{post.idea}</p>
      <p className="mt-2 flex-1 whitespace-pre-line text-sm text-ink-2">{post.caption}</p>
      <p className="mt-2 text-xs text-brand">{post.hashtags.join(" ")}</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
        <span className="inline-flex items-center gap-1">
          <Icon name="clock" size={13} /> {post.bestTime}
        </span>
        <span className="flex items-center gap-3">
        <button
          className="font-semibold text-ink-2 hover:text-foreground"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "Copied" : "Copy caption"}
        </button>
        <a href={`/publishing/compose?day=${post.day}`} className="btn btn-soft btn-sm">
          Post this
        </a>
        </span>
      </div>
    </article>
  );
}
