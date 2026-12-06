import { promises as fs } from "fs";
import sharp from "sharp";
import type { MediaAsset } from "@/lib/types/content";
import { checkUpload, MAX_CLIP_SECONDS } from "./limits";
import { ensureUserDir, mediaPath, newMediaFile } from "./storage";
import { storage } from "../storage";
import { hasFfmpeg, probeVideo } from "./ffmpeg";

export type IngestResult = { ok: true; asset: MediaAsset } | { ok: false; error: string };

/**
 * Validate and store one uploaded file for a user. Photos are auto-rotated and saved as JPEG
 * (max 2400px); clips are stored as-is and probed with ffprobe. Does NOT touch the database:
 * the caller records the returned asset in the content slice.
 */
export async function ingestUpload(opts: {
  userId: string;
  data: Buffer;
  originalName: string;
  mimeType: string;
  uploadedAt: string;
  campaignId?: string;
  taskId?: string;
}): Promise<IngestResult> {
  const name = opts.originalName.slice(0, 120) || "upload";
  const check = checkUpload(opts.mimeType, name, opts.data.length);
  if (!check.ok) return check;
  await ensureUserDir(opts.userId);

  const base = {
    uploadedAt: opts.uploadedAt,
    originalName: name,
    campaignId: opts.campaignId,
    taskId: opts.taskId,
  };

  if (check.kind === "photo") {
    const { id, fileName } = newMediaFile("jpg");
    const file = mediaPath(opts.userId, fileName);
    try {
      const info = await sharp(opts.data, { failOn: "error" })
        .rotate()
        .resize(2400, 2400, { fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 88, mozjpeg: true })
        .toFile(file);
      await storage().commit(opts.userId, fileName, "image/jpeg");
      return {
        ok: true,
        asset: {
          id,
          kind: "photo",
          fileName,
          mimeType: "image/jpeg",
          width: info.width,
          height: info.height,
          sizeBytes: info.size,
          ...base,
        },
      };
    } catch {
      await fs.rm(file, { force: true });
      return { ok: false, error: `${name}: we couldn't open this photo. Please send it as JPG or PNG.` };
    }
  }

  const { id, fileName } = newMediaFile(check.ext);
  const file = mediaPath(opts.userId, fileName);
  await fs.writeFile(file, opts.data);
  const info = await probeVideo(file);
  if ((await hasFfmpeg()) && info.durationSec === undefined) {
    await fs.rm(file, { force: true });
    return { ok: false, error: `${name}: we couldn't read this video. Please send an MP4 or MOV.` };
  }
  if (info.durationSec !== undefined && info.durationSec > MAX_CLIP_SECONDS) {
    await fs.rm(file, { force: true });
    return { ok: false, error: `${name}: please send short clips (under 2 minutes).` };
  }
  await storage().commit(opts.userId, fileName, opts.mimeType || "video/mp4");
  return {
    ok: true,
    asset: {
      id,
      kind: "clip",
      fileName,
      mimeType: check.mime,
      width: info.width,
      height: info.height,
      durationSec: info.durationSec,
      sizeBytes: opts.data.length,
      ...base,
    },
  };
}
