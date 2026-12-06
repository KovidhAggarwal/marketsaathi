import { promises as fs } from "fs";
import path from "path";
import type {
  BrandKit,
  BrandProfile,
  ContentCalendar,
  OnboardingInput,
  Playbook,
} from "./schemas";
import type { AutopilotState } from "./types/autopilot";
import type { SchoolState } from "./school/store";

// A tiny JSON-file database so the MVP runs with zero accounts and zero cost.
// Swap this file for Supabase later; the rest of the app only uses these functions.

export type LedgerEntry = {
  at: string;
  action: string;
  credits: number; // negative = spent, positive = added
  note: string;
};

export type User = {
  id: string;
  createdAt: string;
  plan: PlanId;
  credits: number;
  renewsOn: string;
  onboarding: OnboardingInput;
  profile: BrandProfile | null;
  brandKit: BrandKit | null;
  chosenName: string | null;
  calendar: ContentCalendar | null;
  checklist: Record<string, boolean>;
  ledger: LedgerEntry[];
};

export type PlanId = "free" | "starter" | "growth";

export type DB = {
  users: Record<string, User>;
  // Playbooks are researched once per category and shared by every user.
  playbooks: Record<string, Playbook>;
  // Autopilot agent state per user id. Read/write via src/lib/store/autopilot.ts.
  autopilot?: Record<string, Partial<AutopilotState>>;
  // Marketing School progress + coach chat per user id. Read/write via src/lib/school/store.ts.
  school?: Record<string, Partial<SchoolState>>;
};

// MS_DB_PATH lets tests use a throwaway database file.
const dbPath = () => process.env.MS_DB_PATH ?? path.join(process.cwd(), "data", "db.json");

let queue: Promise<unknown> = Promise.resolve();

export async function readDB(): Promise<DB> {
  try {
    return JSON.parse(await fs.readFile(dbPath(), "utf8")) as DB;
  } catch {
    return { users: {}, playbooks: {} };
  }
}

async function writeDB(db: DB) {
  await fs.mkdir(path.dirname(dbPath()), { recursive: true });
  const tmp = dbPath() + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(db, null, 2));
  await fs.rename(tmp, dbPath());
}

/** Runs read-modify-write operations one at a time so two requests can't overwrite each other. */
export function transact<T>(fn: (db: DB) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const db = await readDB();
    const result = await fn(db);
    await writeDB(db);
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

export async function getUser(id: string | undefined): Promise<User | null> {
  if (!id) return null;
  const db = await readDB();
  return db.users[id] ?? null;
}

export async function getPlaybook(category: string): Promise<Playbook | null> {
  const db = await readDB();
  return db.playbooks[normaliseCategory(category)] ?? null;
}

export function normaliseCategory(category: string) {
  return category.trim().toLowerCase();
}
