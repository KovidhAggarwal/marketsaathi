"use server";

import { revalidatePath } from "next/cache";
// Owner clicks are queued as jobs and run by a worker (src/agent/owner.ts).
import { ownerRunTool as runTool } from "@/agent/owner";
import { TOOL } from "@/agent/contract";
import type { ActionResult } from "@/app/actions";
import { getUser } from "@/lib/db";
import { updateAutopilot } from "@/lib/store/autopilot";
import { agentNow, logActivity } from "@/lib/store/core";
import { currentUserId } from "@/lib/session";

async function uid() {
  const id = await currentUserId();
  if (!id || !(await getUser(id))) throw new Error("Please start onboarding first.");
  return id;
}

export async function makeReportNow(): Promise<ActionResult> {
  try {
    const res = await runTool(await uid(), TOOL.weeklyReport, { force: true });
    revalidatePath("/reports");
    return res.ok ? { ok: true, message: res.summary } : { ok: false, error: res.summary };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
  }
}

/** Simulated: marks the report as sent and logs it. Real WhatsApp sending comes with the WhatsApp connector. */
export async function sendReportToWhatsApp(reportId: string): Promise<ActionResult> {
  try {
    const id = await uid();
    const found = await updateAutopilot(id, (s) => {
      const r = s.intel.reports.find((x) => x.id === reportId);
      if (!r) return false;
      r.sentToWhatsAppAt = agentNow(s).toISOString();
      logActivity(s, { kind: "report", status: "done", title: "Sent your weekly report on WhatsApp (simulated)", href: "/reports" });
      return true;
    });
    revalidatePath("/reports");
    return found ? { ok: true, message: "Sent to your WhatsApp (simulated)." } : { ok: false, error: "Report not found." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
  }
}
