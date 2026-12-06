"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { updateAutopilot } from "@/lib/store/autopilot";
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
