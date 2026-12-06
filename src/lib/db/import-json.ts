import { promises as fs } from "fs";
import path from "path";
import { sql } from "drizzle-orm";
import type { Playbook } from "../schemas";
import type { AutopilotState } from "../types/autopilot";
import { replaceAutopilot } from "../store/autopilot";
import { rows } from "./client";
import { createUser, savePlaybook, userExists, type User } from "./index";

/** Shape of the old single-file database (data/db.json) before the move to Postgres. */
export type LegacyDB = {
  users: Record<string, User>;
  playbooks: Record<string, Playbook>;
  autopilot?: Record<string, Partial<AutopilotState>>;
};

export const legacyJsonPath = () => process.env.MS_DB_PATH ?? path.join(process.cwd(), "data", "db.json");

export type ImportReport = { file: string; users: number; skippedUsers: number; playbooks: number; autopilot: number };

/**
 * One-time import of data/db.json into Postgres. Idempotent: businesses that already exist are
 * skipped, so running it twice does nothing the second time. The JSON file is left untouched.
 */
export async function importLegacyJson(file = legacyJsonPath()): Promise<ImportReport> {
  const legacy = JSON.parse(await fs.readFile(file, "utf8")) as LegacyDB;
  const report: ImportReport = { file, users: 0, skippedUsers: 0, playbooks: 0, autopilot: 0 };
  for (const [key, book] of Object.entries(legacy.playbooks ?? {})) {
    await savePlaybook(key, book);
    report.playbooks++;
  }
  for (const user of Object.values(legacy.users ?? {})) {
    if (await userExists(user.id)) {
      report.skippedUsers++;
      continue;
    }
    await createUser({ ...user, checklist: user.checklist ?? {}, ledger: user.ledger ?? [] });
    report.users++;
    const state = legacy.autopilot?.[user.id];
    if (state) {
      await replaceAutopilot(user.id, state);
      report.autopilot++;
    }
  }
  await rows(sql`INSERT INTO leases (name, holder, expires_at, state)
    VALUES ('import:db.json', 'importer', 'infinity', ${JSON.stringify(report)}::jsonb)
    ON CONFLICT (name) DO UPDATE SET state = EXCLUDED.state RETURNING name`);
  return report;
}

/** On first start with an empty database, bring over the old JSON data automatically (once). */
export async function autoImportLegacyJson(): Promise<ImportReport | null> {
  if (process.env.IMPORT_JSON_ON_START === "0") return null;
  const done = await rows(sql`SELECT 1 FROM leases WHERE name = 'import:db.json'`);
  if (done.length) return null;
  const file = legacyJsonPath();
  try {
    await fs.access(file);
  } catch {
    return null;
  }
  const any = await rows(sql`SELECT 1 FROM businesses LIMIT 1`);
  if (any.length) return null;
  return importLegacyJson(file);
}
