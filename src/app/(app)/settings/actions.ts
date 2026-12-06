"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/session";
import { updateAutopilot } from "@/lib/store/autopilot";
import { logActivity } from "@/lib/store/core";
import type { ActionResult } from "@/app/actions";
import { MODE_LABEL } from "@/agent/runtime/summary";

const SettingsInput = z
  .object({
    mode: z.enum(["approve_all", "auto_posts", "full_auto"]),
    adDailyMaxInr: z.coerce.number().int().min(0, "Daily limit can't be negative").max(100_000),
    adMonthlyMaxInr: z.coerce.number().int().min(0, "Monthly limit can't be negative").max(3_000_000),
    paused: z.boolean(),
    notifyOnWhatsApp: z.boolean(),
  })
  .refine((v) => v.adMonthlyMaxInr >= v.adDailyMaxInr, {
    message: "The monthly limit should be at least the daily limit.",
  });

export async function saveSettings(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = SettingsInput.safeParse({
    mode: formData.get("mode"),
    adDailyMaxInr: formData.get("adDailyMaxInr"),
    adMonthlyMaxInr: formData.get("adMonthlyMaxInr"),
    paused: formData.get("paused") === "on",
    notifyOnWhatsApp: formData.get("notifyOnWhatsApp") === "on",
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form." };

  const v = parsed.data;
  await updateAutopilot(user.id, (s) => {
    const before = s.core.settings;
    const changes: string[] = [];
    if (before.mode !== v.mode) changes.push(`mode → ${MODE_LABEL[v.mode]}`);
    if (before.adDailyMaxInr !== v.adDailyMaxInr || before.adMonthlyMaxInr !== v.adMonthlyMaxInr)
      changes.push(`ad limits → ₹${v.adDailyMaxInr}/day, ₹${v.adMonthlyMaxInr}/month`);
    if (before.paused !== v.paused) changes.push(v.paused ? "paused" : "turned on");
    if (before.notifyOnWhatsApp !== v.notifyOnWhatsApp)
      changes.push(v.notifyOnWhatsApp ? "WhatsApp alerts on" : "WhatsApp alerts off");
    s.core.settings = { ...before, ...v };
    if (changes.length)
      logActivity(s, { kind: "system", status: "done", title: "You updated agent settings", detail: changes.join(", "), href: "/settings" });
  });
  revalidatePath("/settings");
  revalidatePath("/autopilot");
  return { ok: true, message: "Saved. The agent will follow these from its next step." };
}
