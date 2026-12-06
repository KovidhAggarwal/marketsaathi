"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/actions";
// Owner clicks are queued as jobs and run by a worker (src/agent/owner.ts).
import { ownerResolveTask as resolveTask, ownerRunTool as runTool } from "@/agent/owner";
import { TOOL } from "@/agent/contract";
import { currentUserId } from "@/lib/session";
import { getUser } from "@/lib/db";
import { getAutopilot } from "@/lib/store/autopilot";
import { uploadsForTask } from "@/lib/media/library";

async function userId() {
  const id = await currentUserId();
  if (!id || !(await getUser(id))) throw new Error("Please sign in first.");
  return id;
}

function done(res: { ok: boolean; summary: string }): ActionResult {
  revalidatePath("/content");
  return res.ok ? { ok: true, message: res.summary } : { ok: false, error: res.summary };
}

/** Owner finished uploading: resolve the task, which makes posts + Reel and hands them to publishing. */
export async function finishUploading(taskId: string): Promise<ActionResult> {
  try {
    const uid = await userId();
    const { photos, clips } = uploadsForTask(await getAutopilot(uid), taskId);
    if (photos.length + clips.length === 0) {
      return { ok: false, error: "Please upload at least one photo or clip first." };
    }
    return done(await resolveTask(uid, taskId, "approved"));
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
  }
}

export async function skipUploading(taskId: string): Promise<ActionResult> {
  try {
    return done(await resolveTask(await userId(), taskId, "rejected"));
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
  }
}

/** Manual "ask me for photos" for the active campaign (normally the agent does this itself). */
export async function requestShotList(campaignId: string): Promise<ActionResult> {
  try {
    return done(await runTool(await userId(), TOOL.requestMedia, { campaignId }));
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
  }
}
