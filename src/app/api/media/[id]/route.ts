import { currentUserId } from "@/lib/session";
import { getMediaAsset } from "@/lib/store/queries";
import { storage } from "@/lib/storage";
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

  // One indexed row, not the whole autopilot state: this route serves every image on every page.
  const asset = await getMediaAsset(userId, id);
  if (!asset) return new Response("Not found", { status: 404 });

  const store = storage();
  let size: number;
  try {
    size = await store.size(userId, asset.fileName);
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
    const { stream } = await store.open(userId, asset.fileName, { start, end });
    return new Response(stream, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }

  const { stream } = await store.open(userId, asset.fileName);
  return new Response(stream, { status: 200, headers: { ...headers, "Content-Length": String(size) } });
}
