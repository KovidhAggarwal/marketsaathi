"use client";

import { useState } from "react";
import type { CalendarPost } from "@/lib/schemas";

const FORMAT_ICON: Record<CalendarPost["format"], string> = {
  Reel: "🎬",
  Carousel: "🖼️",
  Photo: "📷",
  Story: "⏱️",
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
    <article className={`card flex flex-col p-4 ${post.festival ? "ring-2 ring-accent" : ""}`}>
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-muted">
          Day {post.day} · {date}
        </span>
        <span className="rounded-full bg-brand-soft px-2 py-0.5 font-medium text-brand">
          {FORMAT_ICON[post.format]} {post.format}
        </span>
      </div>
      {post.festival && (
        <p className="mt-2 text-xs font-semibold text-accent">🎉 {post.festival}</p>
      )}
      <p className="mt-2 font-semibold leading-snug">{post.idea}</p>
      <p className="mt-2 flex-1 whitespace-pre-line text-sm">{post.caption}</p>
      <p className="mt-2 text-xs text-brand">{post.hashtags.join(" ")}</p>
      <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
        <span>⏰ Post at {post.bestTime}</span>
        <a href={`/publishing/compose?day=${post.day}`} className="font-semibold text-brand underline">
          Post this
        </a>
        <button
          className="font-semibold text-brand"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "Copied ✓" : "Copy caption"}
        </button>
      </div>
    </article>
  );
}
