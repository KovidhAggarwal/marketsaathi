"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/session";
// Owner clicks are queued as jobs and run by a worker (src/agent/owner.ts).
import { ownerResolveTask as resolveTask } from "@/agent/owner";
import type { ActionResult } from "@/app/actions";

const Input = z.object({
  taskId: z.string().min(1),
  decision: z.enum(["approved", "rejected", "chosen"]),
  choiceId: z.string().optional(),
  ownerNote: z.string().trim().max(500).optional(),
});

/** Owner answers an approval task: choose an option, approve or reject (with an optional note). */
export async function answerTask(input: z.input<typeof Input>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That answer didn't look right. Please try again." };
  const { taskId, decision, choiceId, ownerNote } = parsed.data;
  if (decision === "chosen" && !choiceId) return { ok: false, error: "Please pick one of the options." };

  const res = await resolveTask(user.id, taskId, decision, { choiceId, ownerNote: ownerNote || undefined });
  revalidatePath("/approvals");
  revalidatePath("/autopilot");
  return res.ok ? { ok: true, message: res.summary } : { ok: false, error: res.summary };
}
