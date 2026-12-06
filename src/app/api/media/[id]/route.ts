import { createReadStream, promises as fs } from "fs";
import { Readable } from "stream";
import { currentUserId } from "@/lib/session";
import { getAutopilot } from "@/lib/store/autopilot";
import { findMedia } from "@/lib/media/library";
import { mediaPath } from "@/lib/media/storage";
import { mimeForFile } from "@/lib/media/limits";

export const runtime = "nodejs";

const ID = /^[A-Za-z0-9-]{1,64}$/;

/**
 * GET /api/media/<assetId>: serves one of the CURRENT user's media files.
 * Looks the id up in the user's own content slice (never trusts a path from the URL)
 * and supports Range requests so <video> can seek on phones.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await currentUserId();
  if (!userId) return new Response("Not signed in", { status: 401 });
  if (!ID.test(id)) return new Response("Not found", { status: 404 });

  const asset = findMedia(await getAutopilot(userId), id);
  if (!asset) return new Response("Not found", { status: 404 });

  let file: string;
  let size: number;
  try {
    file = mediaPath(userId, asset.fileName);
    size = (await fs.stat(file)).size;
  } catch {
    return new Response("Not found", { status: 404 });
  }

  const headers: Record<string, string> = {
    "Content-Type": asset.mimeType || mimeForFile(asset.fileName),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  };
  if (new URL(req.url).searchParams.has("download")) {
    headers["Content-Disposition"] = `attachment; filename="${asset.fileName}"`;
  }

  const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(size - 1, end);
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    const stream = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream;
    return new Response(stream, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }

  const stream = Readable.toWeb(createReadStream(file)) as ReadableStream;
  return new Response(stream, { status: 200, headers: { ...headers, "Content-Length": String(size) } });
}
