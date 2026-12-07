"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { mutateUser } from "@/lib/db";
import { NotEnoughCreditsError } from "@/lib/credits";
// Owner clicks are queued as jobs and run by a worker (src/agent/owner.ts).
import { ownerCoachTurn, ownerRunTool as runTool } from "@/agent/owner";
import { TOOL } from "@/agent/contract";
import { updateAutopilot } from "@/lib/store/autopilot";
import { logActivity } from "@/lib/store/core";
import { getLesson } from "@/lib/school/curriculum";
import type { CoachMessage } from "@/lib/school/store";
import {
  clearCoachChat,
  exerciseOwnerNote,
  markExerciseDone,
  markExerciseHanded,
  markLessonRead,
  saveQuizAttempt,
} from "@/lib/school/service";
import type { ActionResult } from "@/app/actions";

function failure(err: unknown): { ok: false; error: string } {
  if (err instanceof NotEnoughCreditsError) {
    return { ok: false, error: `${err.message} Top up or upgrade on the Credits page.` };
  }
  console.error(err);
  return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
}

/**
 * "Hand to my agent" on a lesson's do-this-week exercise: the agent turns it into campaign
 * ideas (choose_campaign task on Approvals), same path as Brand Playbooks' copy-this moves.
 */
export async function handExerciseToAgent(lessonId: string): Promise<ActionResult> {
  const user = await requireUser();
  const lesson = getLesson(lessonId);
  const ownerNote = exerciseOwnerNote(lessonId);
  if (!lesson || !ownerNote) return { ok: false, error: "That lesson isn't here any more. Reload the page." };

  const res = await runTool(user.id, TOOL.proposeCampaigns, { ownerNote });
  if (!res.ok) return { ok: false, error: res.summary };
  if (res.summary.startsWith("Skipped:")) {
    return { ok: false, error: `${res.summary.replace("Skipped: ", "")} Finish or stop it first, then try again.` };
  }

  await markExerciseHanded(user.id, lessonId);
  await updateAutopilot(user.id, (s) => {
    logActivity(s, {
      kind: "idea",
      status: "done",
      title: `🎓 From Marketing School: ${lesson.exercise.title}`,
      detail: lesson.exercise.agentBrief,
      href: `/school/${lesson.id}`,
    });
  });
  await mutateUser(user.id, (u) => {
    u.checklist.school = true;
  });
  revalidatePath("/approvals");
  revalidatePath("/autopilot");
  revalidatePath("/school");
  return { ok: true, message: "Sent to your agent. Pick a campaign on the Approvals page." };
}

export async function markRead(lessonId: string): Promise<ActionResult> {
  const user = await requireUser();
  try {
    await markLessonRead(user.id, lessonId);
  } catch (err) {
    return failure(err);
  }
  revalidatePath("/school");
  revalidatePath(`/school/${lessonId}`);
  return { ok: true, message: "Marked as read." };
}

export async function submitQuiz(
  lessonId: string,
  answers: number[],
): Promise<{ ok: true; score: number; total: number } | { ok: false; error: string }> {
  const user = await requireUser();
  try {
    const r = await saveQuizAttempt(user.id, lessonId, answers);
    revalidatePath("/school");
    revalidatePath(`/school/${lessonId}`);
    return { ok: true, ...r };
  } catch (err) {
    return failure(err);
  }
}

export async function toggleExerciseDone(lessonId: string, done: boolean): Promise<ActionResult> {
  const user = await requireUser();
  try {
    await markExerciseDone(user.id, lessonId, done);
  } catch (err) {
    return failure(err);
  }
  revalidatePath("/school");
  revalidatePath(`/school/${lessonId}`);
  return { ok: true, message: done ? "Nice work! Marked as done." : "Marked as not done." };
}

export async function sendCoachMessage(
  text: string,
  lessonId?: string,
): Promise<{ ok: true; chat: CoachMessage[] } | { ok: false; error: string }> {
  const user = await requireUser();
  const res = await ownerCoachTurn(user.id, text, lessonId);
  if (!res.ok) {
    const lowCredits = /^This needs \d+ credits/.test(res.error);
    return { ok: false, error: lowCredits ? `${res.error} Top up or upgrade on the Credits page.` : res.error };
  }
  revalidatePath("/school/coach");
  return res;
}

export async function resetCoachChat(): Promise<ActionResult> {
  const user = await requireUser();
  await clearCoachChat(user.id);
  revalidatePath("/school/coach");
  return { ok: true, message: "Started a fresh chat." };
}
