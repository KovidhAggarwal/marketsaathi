"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/actions";
import { getUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";
// Owner clicks are queued as jobs and run by a worker (src/agent/owner.ts).
import { ownerRunTool as runTool } from "@/agent/owner";
import { TOOL, type ToolName } from "@/agent/contract";
import { updateAutopilot } from "@/lib/store/autopilot";

const STEPS: ToolName[] = [TOOL.schedulePosts, TOOL.publishDuePosts, TOOL.collectMetrics, TOOL.boostBestPost, TOOL.optimizeAds];

async function userIdOrThrow() {
  const user = await getUser(await currentUserId());
  if (!user) throw new Error("Please start onboarding first.");
  return user.id;
}

/** Run one publishing/ads step now (the scheduler normally does this). */
export async function runStep(tool: ToolName): Promise<ActionResult> {
  try {
    if (!STEPS.includes(tool)) throw new Error("Not a publishing step.");
    const res = await runTool(await userIdOrThrow(), tool);
    revalidatePath("/publishing");
    return res.ok ? { ok: true, message: res.summary } : { ok: false, error: res.summary };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
  }
}

/** Owner asked for a change earlier but now wants the post to go out as it is. */
export async function scheduleAnyway(postId: string): Promise<ActionResult> {
  try {
    const userId = await userIdOrThrow();
    await updateAutopilot(userId, (s) => {
      for (const n of s.publishing.postNotes ?? []) if (n.postId === postId) n.open = false;
    });
    const res = await runTool(userId, TOOL.schedulePosts, { postIds: [postId] });
    revalidatePath("/publishing");
    return res.ok ? { ok: true, message: res.summary } : { ok: false, error: res.summary };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
  }
}
