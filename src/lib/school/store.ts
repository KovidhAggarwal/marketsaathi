import { sql } from "drizzle-orm";
import { db, withTx } from "../db";

// Marketing School data for one user: lesson progress + the coach chat.
// Stored in Postgres: one school_state row per business (progress + chat as JSONB).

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

type Row = { progress: SchoolState["progress"]; chat: CoachMessage[] };

async function readRow(userId: string, lock: boolean): Promise<Row | undefined> {
  const q = lock
    ? sql`SELECT progress, chat FROM school_state WHERE business_id = ${userId} FOR UPDATE`
    : sql`SELECT progress, chat FROM school_state WHERE business_id = ${userId}`;
  const r = (await (await db()).execute(q)) as unknown as { rows: Row[] };
  return r.rows[0];
}

export async function getSchool(userId: string): Promise<SchoolState> {
  return hydrateSchoolState(await readRow(userId, false));
}

/** Atomic read-modify-write of one user's school state (row locked inside a transaction). */
export function updateSchool<T>(userId: string, fn: (state: SchoolState) => T | Promise<T>): Promise<T> {
  return withTx(async (d) => {
    await d.execute(sql`INSERT INTO school_state (business_id) VALUES (${userId}) ON CONFLICT DO NOTHING`);
    const state = hydrateSchoolState(await readRow(userId, true));
    const result = await fn(state);
    state.chat = state.chat.slice(-MAX_STORED_MESSAGES);
    await d.execute(
      sql`UPDATE school_state SET progress = ${JSON.stringify(state.progress)}::jsonb, chat = ${JSON.stringify(state.chat)}::jsonb, updated_at = now() WHERE business_id = ${userId}`,
    );
    return result;
  });
}

export function lessonDone(p: LessonProgress | undefined): boolean {
  return Boolean(p?.quiz || p?.readAt);
}
