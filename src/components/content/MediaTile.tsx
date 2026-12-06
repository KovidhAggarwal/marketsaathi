import { mediaUrl, type MediaAsset } from "@/lib/types/content";
import { Icon } from "@/components/ui/Icon";

/** Square thumbnail for an uploaded photo or clip. */
export function MediaTile({ asset }: { asset: MediaAsset }) {
  const src = mediaUrl(asset.id);
  return (
    <figure className="relative aspect-square overflow-hidden rounded-xl bg-surface-2 ring-1 ring-line">
      {asset.kind === "clip" ? (
        <video src={`${src}#t=0.5`} className="h-full w-full object-cover" muted playsInline preload="metadata" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={asset.originalName ?? "Uploaded photo"} className="h-full w-full object-cover" loading="lazy" />
      )}
      {asset.kind === "clip" && (
        <figcaption className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
          <Icon name="play" size={9} strokeWidth={2.5} />
          {asset.durationSec ? `${Math.round(asset.durationSec)}s` : "clip"}
        </figcaption>
      )}
    </figure>
  );
}
