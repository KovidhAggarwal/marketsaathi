import { randomUUID } from "crypto";
import { getUser } from "../db";
import { aiMode } from "../ai/provider";
import { withCredits } from "../credits";
import { getLesson, scoreQuiz } from "./curriculum";
import {
  coachCachedContext,
  CoachReplySchema,
  historyForModel,
  mockCoachReply,
  ownerContextText,
  type CoachReply,
} from "./coach";
import { getSchool, updateSchool, type CoachMessage } from "./store";

// Business logic for Marketing School. No Next.js imports, so tests can call it directly.

export const MAX_MESSAGE_CHARS = 1200;

/**
 * One coach turn: charge credits (refunded if the AI fails), get a reply (mock or Claude),
 * then store the owner's message and the reply together.
 */
export async function coachTurn(userId: string, rawText: string, lessonId?: string): Promise<CoachMessage[]> {
  const text = rawText.trim().slice(0, MAX_MESSAGE_CHARS);
  if (!text) throw new Error("Type a message first.");
  const user = await getUser(userId);
  if (!user) throw new Error("User not found");
  const hint = lessonId && getLesson(lessonId) ? lessonId : undefined;

  const mode = aiMode();
  const reply = await withCredits(userId, "coachMessage", "Marketing Coach reply", async () => {
    const { chat } = await getSchool(userId);
    if (mode === "live") return liveCoachReply(user, chat, text, hint);
    return mockCoachReply({ message: text, user, history: chat, lessonId: hint });
  });

  const now = new Date().toISOString();
  const mine: CoachMessage = { id: randomUUID(), role: "user", text, at: now };
  const theirs: CoachMessage = {
    id: randomUUID(),
    role: "coach",
    text: reply.reply,
    at: now,
    lessonIds: reply.lessonIds.filter((id) => getLesson(id)).slice(0, 3),
    nextSteps: reply.nextSteps.slice(0, 5),
    by: mode === "live" ? "claude" : "mock",
  };
  return updateSchool(userId, (s) => {
    s.chat.push(mine, theirs);
    return s.chat;
  });
}

async function liveCoachReply(
  user: NonNullable<Awaited<ReturnType<typeof getUser>>>,
  chat: CoachMessage[],
  text: string,
  lessonId?: string,
): Promise<CoachReply> {
  const { askStructuredChat } = await import("../ai/structured");
  const lesson = lessonId ? getLesson(lessonId) : undefined;
  const messages = [
    ...historyForModel(chat),
    { role: "user" as const, content: lesson ? `[I'm asking about the lesson "${lesson.title}" (${lesson.id}).]\n${text}` : text },
  ];
  return askStructuredChat({
    schema: CoachReplySchema,
    cachedContext: coachCachedContext(),
    ownerContext: ownerContextText(user),
    messages,
  });
}

export async function clearCoachChat(userId: string) {
  await updateSchool(userId, (s) => {
    s.chat = [];
  });
}

export async function markLessonRead(userId: string, lessonId: string) {
  if (!getLesson(lessonId)) throw new Error("Unknown lesson.");
  await updateSchool(userId, (s) => {
    const p = (s.progress[lessonId] ??= {});
    p.readAt ??= new Date().toISOString();
  });
}

export async function saveQuizAttempt(userId: string, lessonId: string, answers: number[]) {
  const lesson = getLesson(lessonId);
  if (!lesson) throw new Error("Unknown lesson.");
  if (answers.length !== lesson.quiz.length) throw new Error("Please answer every question.");
  const result = scoreQuiz(lesson, answers);
  await updateSchool(userId, (s) => {
    const p = (s.progress[lessonId] ??= {});
    const at = new Date().toISOString();
    p.readAt ??= at;
    // Keep the best score.
    if (!p.quiz || result.score >= p.quiz.score) p.quiz = { ...result, at };
  });
  return result;
}

export async function markExerciseDone(userId: string, lessonId: string, done: boolean) {
  if (!getLesson(lessonId)) throw new Error("Unknown lesson.");
  await updateSchool(userId, (s) => {
    const p = (s.progress[lessonId] ??= {});
    if (done) p.exerciseDoneAt = new Date().toISOString();
    else delete p.exerciseDoneAt;
  });
}

export async function markExerciseHanded(userId: string, lessonId: string) {
  await updateSchool(userId, (s) => {
    const p = (s.progress[lessonId] ??= {});
    p.handedAt = new Date().toISOString();
  });
}

/** The note the campaign planner gets. It reads "Build it around: <title>. <detail>". */
export function exerciseOwnerNote(lessonId: string): string | null {
  const lesson = getLesson(lessonId);
  if (!lesson) return null;
  const title = lesson.exercise.title.replace(/[.]/g, "").trim();
  return `Build it around: ${title}. ${lesson.exercise.agentBrief} (From the Marketing School lesson "${lesson.title}", framework: ${lesson.framework}.)`;
}
