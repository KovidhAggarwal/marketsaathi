import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/session";
import { getUser } from "@/lib/db";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { agentNow, findTask, logActivity } from "@/lib/store/core";
import { ingestUpload } from "@/lib/media/ingest";
import { MAX_FILES_PER_UPLOAD } from "@/lib/media/limits";
import type { MediaAsset, UploadMediaPayload } from "@/lib/types/content";

export const runtime = "nodejs";

/**
 * POST multipart/form-data: files (one or many), optional taskId (an upload_media task).
 * Stores files under data/uploads/<userId>/ and records MediaAssets in the content slice.
 */
export async function POST(req: Request) {
  const userId = await currentUserId();
  if (!userId || !(await getUser(userId))) {
    return NextResponse.json({ ok: false, error: "Please sign in first." }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "Upload could not be read." }, { status: 400 });
  }
  const files = form.getAll("files").filter((f): f is File => typeof f === "object" && "arrayBuffer" in f);
  if (files.length === 0) return NextResponse.json({ ok: false, error: "No files received." }, { status: 400 });
  if (files.length > MAX_FILES_PER_UPLOAD) {
    return NextResponse.json(
      { ok: false, error: `Please send at most ${MAX_FILES_PER_UPLOAD} files at a time.` },
      { status: 400 },
    );
  }

  const state = await getAutopilot(userId);
  const taskIdRaw = form.get("taskId");
  const task = typeof taskIdRaw === "string" && taskIdRaw ? findTask(state, taskIdRaw) : undefined;
  if (task && (task.type !== "upload_media" || task.status !== "pending")) {
    return NextResponse.json({ ok: false, error: "This photo request is already closed." }, { status: 409 });
  }
  const campaignId = (task?.payload as Partial<UploadMediaPayload> | undefined)?.campaignId;
  const uploadedAt = agentNow(state).toISOString();

  const saved: MediaAsset[] = [];
  const errors: string[] = [];
  for (const file of files) {
    const res = await ingestUpload({
      userId,
      data: Buffer.from(await file.arrayBuffer()),
      originalName: file.name,
      mimeType: file.type,
      uploadedAt,
      campaignId,
      taskId: task?.id,
    });
    if (res.ok) saved.push(res.asset);
    else errors.push(res.error);
  }

  if (saved.length > 0) {
    await updateAutopilot(userId, (s) => {
      for (const a of saved) s.content.media.unshift(a);
      const photos = saved.filter((a) => a.kind === "photo").length;
      const clips = saved.length - photos;
      const parts = [photos && `${photos} photo${photos > 1 ? "s" : ""}`, clips && `${clips} clip${clips > 1 ? "s" : ""}`]
        .filter(Boolean)
        .join(" and ");
      logActivity(s, { kind: "content", status: "done", title: `Got ${parts} from you`, href: "/content" });
    });
  }

  return NextResponse.json(
    {
      ok: saved.length > 0,
      saved: saved.map((a) => ({ id: a.id, kind: a.kind, name: a.originalName })),
      errors,
    },
    { status: saved.length > 0 ? 200 : 400 },
  );
}
