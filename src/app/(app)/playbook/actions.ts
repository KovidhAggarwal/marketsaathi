"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { getPlaybook, mutateUser } from "@/lib/db";
import { resolvePlaybook } from "@/lib/playbooks";
// Owner clicks are queued as jobs and run by a worker (src/agent/owner.ts).
import { ownerRunTool as runTool } from "@/agent/owner";
import { TOOL } from "@/agent/contract";
import { updateAutopilot } from "@/lib/store/autopilot";
import { logActivity } from "@/lib/store/core";
import type { ActionResult } from "@/app/actions";

/**
 * "Hand to my agent" on a copy-this move: the agent turns the move into campaign ideas
 * (choose_campaign task on the Approvals page), same path as the Night Watchman's "Plan for this".
 */
export async function handMoveToAgent(category: string, brandName: string, moveIndex: number): Promise<ActionResult> {
  const user = await requireUser();
  const book = resolvePlaybook(category, await getPlaybook(category));
  const brand = book?.brands.find((b) => b.name === brandName);
  const move = brand?.copyThis[moveIndex];
  if (!brand || !move) return { ok: false, error: "That idea isn't here any more. Reload the page." };

  // The campaign planner reads "Build it around: <title>. <detail>", so keep the title free of full stops.
  const title = move.title.replace(/[.]/g, "").trim();
  const res = await runTool(user.id, TOOL.proposeCampaigns, {
    ownerNote: `Build it around: ${title}. ${move.how} (Idea copied from ${brand.name}'s growth story; budget ${move.cost}.)`,
  });
  if (!res.ok) return { ok: false, error: res.summary };
  if (res.summary.startsWith("Skipped:")) {
    return { ok: false, error: `${res.summary.replace("Skipped: ", "")} Finish or stop it first, then try again.` };
  }

  await updateAutopilot(user.id, (s) => {
    logActivity(s, {
      kind: "idea",
      status: "done",
      title: `📚 Copied from ${brand.name}: ${move.title}`,
      detail: move.how,
      href: "/playbook",
    });
  });
  await mutateUser(user.id, (u) => {
    u.checklist.playbook = true;
  });
  revalidatePath("/approvals");
  revalidatePath("/autopilot");
  revalidatePath("/dashboard");
  return { ok: true, message: "Sent to your agent. Pick a campaign on the Approvals page." };
}
