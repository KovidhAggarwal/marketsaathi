// What the owner may upload. Phone photos/clips are the target.

export const PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};

export const CLIP_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "video/3gpp": "3gp",
  "video/x-matroska": "mkv",
};

export const MAX_PHOTO_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_CLIP_BYTES = 150 * 1024 * 1024; // 150 MB
export const MAX_FILES_PER_UPLOAD = 12;
export const MAX_CLIP_SECONDS = 120;

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  "3gp": "video/3gpp",
  mkv: "video/x-matroska",
};

/** Browsers sometimes send "" or application/octet-stream; fall back to the extension. */
export function normaliseMime(mime: string, fileName: string): string {
  const m = (mime || "").toLowerCase();
  if (PHOTO_TYPES[m] || CLIP_TYPES[m]) return m;
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return EXT_TO_MIME[ext] ?? m;
}

export type UploadCheck =
  | { ok: true; kind: "photo" | "clip"; ext: string; mime: string }
  | { ok: false; error: string };

export function checkUpload(mime: string, fileName: string, size: number): UploadCheck {
  const m = normaliseMime(mime, fileName);
  if (PHOTO_TYPES[m]) {
    if (size > MAX_PHOTO_BYTES) return { ok: false, error: `${fileName}: photo is over 20 MB.` };
    return { ok: true, kind: "photo", ext: PHOTO_TYPES[m], mime: m };
  }
  if (CLIP_TYPES[m]) {
    if (size > MAX_CLIP_BYTES) return { ok: false, error: `${fileName}: video is over 150 MB.` };
    return { ok: true, kind: "clip", ext: CLIP_TYPES[m], mime: m };
  }
  return { ok: false, error: `${fileName}: please send a photo (JPG/PNG/HEIC) or a video (MP4/MOV).` };
}

export function mimeForFile(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return EXT_TO_MIME[ext] ?? "application/octet-stream";
}
