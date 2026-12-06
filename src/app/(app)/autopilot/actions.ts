"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
// Owner clicks are queued as jobs and run by a worker (src/agent/owner.ts).
import { ownerRunTool as runTool } from "@/agent/owner";
import { TOOL } from "@/agent/contract";
import { logActivity } from "@/lib/store/core";
import type { ActionResult } from "@/app/actions";

export async function setPaused(paused: boolean): Promise<ActionResult> {
  const user = await requireUser();
  await updateAutopilot(user.id, (s) => {
    if (s.core.settings.paused === paused) return;
    s.core.settings.paused = paused;
    logActivity(s, {
      kind: "system",
      status: "done",
      title: paused ? "⏸️ You paused autopilot" : "▶️ You turned autopilot back on",
      href: "/settings",
    });
  });
  revalidatePath("/autopilot");
  revalidatePath("/settings");
  return { ok: true, message: paused ? "Autopilot paused." : "Autopilot is on." };
}

/** "Plan for this" on a Night Watchman moment: ask the agent for campaign ideas built around it. */
export async function planForMoment(insightId: string): Promise<ActionResult> {
  const user = await requireUser();
  const s = await getAutopilot(user.id);
  const i = s.intel.insights.find((x) => x.id === insightId);
  if (!i) return { ok: false, error: "That moment has passed or was refreshed. Reload the page." };
  const res = await runTool(user.id, TOOL.proposeCampaigns, {
    ownerNote: `Build it around: ${i.title}. ${i.suggestion ?? ""}`.trim(),
  });
  revalidatePath("/autopilot");
  revalidatePath("/approvals");
  if (!res.ok) return { ok: false, error: res.summary };
  if (res.summary.startsWith("Skipped:")) {
    return { ok: false, error: `${res.summary.replace("Skipped: ", "")} Finish or stop it first, then plan for this.` };
  }
  return { ok: true, message: "Made campaign ideas for this. Pick one on the Approvals page." };
}
