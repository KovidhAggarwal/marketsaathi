"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/actions";
import { composePost, retryChannel, type ComposeInput } from "@/agent/composer";
import type { Channel } from "@/lib/types/core";
import { currentUserId } from "@/lib/session";
import { getUser } from "@/lib/db";

async function userIdOrThrow() {
  const user = await getUser(await currentUserId());
  if (!user) throw new Error("Please start onboarding first.");
  return user.id;
}

/** The composer's one button. Saves the post; "now" queues one publish job per channel straight away. */
export async function submitCompose(input: ComposeInput): Promise<ActionResult & { postId?: string }> {
  try {
    const r = await composePost(await userIdOrThrow(), input);
    if (!r.ok) return { ok: false, error: r.error };
    revalidatePath("/publishing");
    revalidatePath("/calendar");
    return { ok: true, message: r.now ? "Posting now. Watch each channel below." : "Scheduled.", postId: r.postId };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
  }
}

export async function retryChannelAction(postId: string, channel: Channel): Promise<ActionResult> {
  try {
    const ok = await retryChannel(await userIdOrThrow(), postId, channel);
    revalidatePath("/publishing");
    return ok ? { ok: true, message: "Trying again." } : { ok: false, error: "That channel isn't failed any more." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
  }
}
