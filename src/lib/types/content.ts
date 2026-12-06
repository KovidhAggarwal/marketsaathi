// CONTENT SLICE: owned by the Content Studio module (session "content").
// Other modules may READ this slice; only the content module writes it.

/** photo/clip = the owner's real uploads; image_out/reel_out = what the agent made from them. */
export type MediaKind = "photo" | "clip" | "image_out" | "reel_out";

export type MediaAsset = {
  id: string;
  kind: MediaKind;
  fileName: string; // stored under data/uploads/<userId>/ ; served at /api/media/<id>
  mimeType: string;
  uploadedAt: string;
  sourceIds?: string[]; // for outputs: which uploads they were made from
  width?: number;
  height?: number;
  durationSec?: number;
  sizeBytes?: number;
  originalName?: string; // the owner's file name, for display only
  campaignId?: string;
  taskId?: string; // the upload_media task this upload answered
  postId?: string; // for outputs: the draft Post that uses it
};

/** One item on the shot list the agent sends the owner (upload_media task payload). */
export type ShotItem = {
  id: string;
  kind: "photo" | "clip";
  label: string; // "Gift box from the top, on a wooden table, in daylight"
  tip?: string; // "Near a window, no flash"
  seconds?: string; // clips only, e.g. "5–10 sec"
};

/** Payload of an upload_media task created by request_media. */
export type UploadMediaPayload = {
  campaignId?: string;
  shots: ShotItem[];
};

export type ContentSlice = {
  media: MediaAsset[];
};

export function defaultContentSlice(): ContentSlice {
  return { media: [] };
}

/** Public URL for a media asset (served by src/app/api/media/[id]/route.ts). */
export function mediaUrl(id: string) {
  return `/api/media/${id}`;
}
