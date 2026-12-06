import { readDB, transact } from "../db";

// Marketing School data for one user: lesson progress + the coach chat.
// Kept JSON-shaped and in its own slice (db.school[userId]) so it moves cleanly
// to a Postgres JSONB column (or its own table) when storage changes.

export type LessonProgress = {
  readAt?: string;
  quiz?: { score: number; total: number; at: string };
  /** When the owner marked the "do this week" exercise as done. */
  exerciseDoneAt?: string;
  /** When the exercise was handed to the agent. */
  handedAt?: string;
};

export type CoachRole = "user" | "coach";

export type CoachMessage = {
  id: string;
  role: CoachRole;
  text: string;
  at: string;
  /** Coach only: lesson ids the reply leans on. */
  lessonIds?: string[];
  /** Coach only: concrete next steps. */
  nextSteps?: string[];
  /** Coach only: who answered. */
  by?: "mock" | "claude";
};

export type SchoolState = {
  version: 1;
  progress: Record<string, LessonProgress>;
  chat: CoachMessage[];
};

/** Most messages we keep per user; older ones drop off. */
export const MAX_STORED_MESSAGES = 80;

export function emptySchoolState(): SchoolState {
  return { version: 1, progress: {}, chat: [] };
}

export function hydrateSchoolState(raw: Partial<SchoolState> | undefined): SchoolState {
  const base = emptySchoolState();
  if (!raw) return base;
  return {
    version: 1,
    progress: raw.progress && typeof raw.progress === "object" ? { ...raw.progress } : base.progress,
    chat: Array.isArray(raw.chat) ? raw.chat.slice(-MAX_STORED_MESSAGES) : base.chat,
  };
}

export async function getSchool(userId: string): Promise<SchoolState> {
  const db = await readDB();
  return hydrateSchoolState(db.school?.[userId]);
}

/** Atomic read-modify-write of one user's school state. */
export function updateSchool<T>(userId: string, fn: (state: SchoolState) => T | Promise<T>): Promise<T> {
  return transact(async (db) => {
    db.school ??= {};
    const state = hydrateSchoolState(db.school[userId]);
    const result = await fn(state);
    state.chat = state.chat.slice(-MAX_STORED_MESSAGES);
    db.school[userId] = state;
    return result;
  });
}

export function lessonDone(p: LessonProgress | undefined): boolean {
  return Boolean(p?.quiz || p?.readAt);
}
