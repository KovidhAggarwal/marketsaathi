"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/actions";
// Owner clicks are queued as jobs and run by a worker (src/agent/owner.ts).
import { ownerRunTool as runTool } from "@/agent/owner";
import { TOOL } from "@/agent/contract";
import { currentUserId } from "@/lib/session";

/** "Look for ideas now": run research, then propose campaigns (the tool skips itself if not needed). */
export async function scanNow(): Promise<ActionResult> {
  const id = await currentUserId();
  if (!id) return { ok: false, error: "Please start onboarding first." };
  const research = await runTool(id, TOOL.researchTrends);
  if (!research.ok) return { ok: false, error: research.summary };
  const ideas = await runTool(id, TOOL.proposeCampaigns);
  revalidatePath("/insights");
  return { ok: true, message: ideas.summary.startsWith("Skipped") ? research.summary : `${research.summary} ${ideas.summary}` };
}
