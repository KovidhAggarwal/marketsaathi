"use client";

import { useEffect, useRef, useState } from "react";
import type { PostKind } from "@/lib/types/core";

import { Icon } from "@/components/ui/Icon";
import { POST_KIND_ICON } from "./channel-icons";

/**
 * Square/vertical preview of a post's first media file (served by the content module at
 * /api/media/<id>). Falls back to a branded tile when the file isn't available yet.
 */
export function PostPreview({
  mediaId,
  kind,
  isVideo,
  caption,
}: {
  mediaId?: string;
  kind: PostKind;
  isVideo?: boolean;
  caption: string;
}) {
  const [broken, setBroken] = useState(!mediaId);
  const imgRef = useRef<HTMLImageElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  // The file may fail to load before React hydrates (so onError never fires): check on mount.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) setBroken(true);
    const v = videoRef.current;
    if (v && (v.error || v.networkState === HTMLMediaElement.NETWORK_NO_SOURCE)) setBroken(true);
  }, []);
  const aspect = kind === "reel" ? "aspect-[9/16] max-h-72" : "aspect-square";
  if (broken) {
    return (
      <div
        className={`${aspect} flex w-full flex-col items-center justify-center gap-2 rounded-xl bg-surface-2 p-3 text-center`}
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface text-subtle shadow-card">
          <Icon name={POST_KIND_ICON[kind]} size={20} />
        </span>
        <span className="line-clamp-3 text-xs text-muted">{caption.split("\n")[0]}</span>
      </div>
    );
  }
  const src = `/api/media/${mediaId}`;
  return isVideo ? (
    <video
      ref={videoRef}
      src={src}
      className={`${aspect} w-full rounded-xl bg-black object-cover`}
      muted
      playsInline
      controls
      preload="metadata"
      onError={() => setBroken(true)}
    />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imgRef}
      src={src}
      alt={caption.split("\n")[0]}
      className={`${aspect} w-full rounded-xl object-cover`}
      onError={() => setBroken(true)}
    />
  );
}
