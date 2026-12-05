// CONTENT SLICE: owned by the Content Studio module (session "content").
// Other modules may READ this slice; only the content module writes it.

export type MediaKind = "photo" | "clip" | "image_out" | "reel_out";

export type MediaAsset = {
  id: string;
  kind: MediaKind;
  fileName: string; // stored under data/uploads/<userId>/
  mimeType: string;
  uploadedAt: string;
  sourceIds?: string[]; // for outputs: which uploads they were made from
  width?: number;
  height?: number;
  durationSec?: number;
};

export type ContentSlice = {
  media: MediaAsset[];
};

export function defaultContentSlice(): ContentSlice {
  return { media: [] };
}
