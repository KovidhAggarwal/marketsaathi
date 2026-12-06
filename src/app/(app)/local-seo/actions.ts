"use server";

import { revalidatePath } from "next/cache";
// Owner clicks are queued as jobs and run by a worker (src/agent/owner.ts).
import { ownerResolveTask as resolveTask, ownerRunTool as runTool } from "@/agent/owner";
import { TOOL } from "@/agent/contract";
import type { ActionResult } from "@/app/actions";
import { getUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";

async function uid() {
  const id = await currentUserId();
  if (!id || !(await getUser(id))) throw new Error("Please start onboarding first.");
  return id;
}

async function wrap(fn: (userId: string) => Promise<{ ok: boolean; summary: string }>): Promise<ActionResult> {
  try {
    const res = await fn(await uid());
    revalidatePath("/local-seo");
    return res.ok ? { ok: true, message: res.summary } : { ok: false, error: res.summary };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
  }
}

export async function updateGoogleNow(): Promise<ActionResult> {
  return wrap((id) => runTool(id, TOOL.updateGoogleProfile));
}

export async function checkReviewsNow(): Promise<ActionResult> {
  return wrap((id) => runTool(id, TOOL.replyToReviews));
}

export async function answerGbpTask(taskId: string, approve: boolean): Promise<ActionResult> {
  return wrap((id) => resolveTask(id, taskId, approve ? "approved" : "rejected"));
}
