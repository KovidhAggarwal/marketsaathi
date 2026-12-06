import { mediaUrl, type MediaAsset } from "@/lib/types/content";

/** Square thumbnail for an uploaded photo or clip. */
export function MediaTile({ asset }: { asset: MediaAsset }) {
  const src = mediaUrl(asset.id);
  return (
    <figure className="relative aspect-square overflow-hidden rounded-xl border border-line bg-black/5">
      {asset.kind === "clip" ? (
        <video src={`${src}#t=0.5`} className="h-full w-full object-cover" muted playsInline preload="metadata" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={asset.originalName ?? "Uploaded photo"} className="h-full w-full object-cover" loading="lazy" />
      )}
      <figcaption className="absolute bottom-1 left-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
        {asset.kind === "clip" ? `🎬 ${asset.durationSec ? `${Math.round(asset.durationSec)}s` : "clip"}` : "📷"}
      </figcaption>
    </figure>
  );
}
