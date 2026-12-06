import { sql } from "drizzle-orm";
import type { Db } from "./client";
import { MIGRATIONS } from "./migrations";

/** Minimal raw access both drivers give us: run multi-statement SQL, and run a query for rows. */
export type RawSql = {
  exec: (text: string) => Promise<void>;
  query: <T>(text: string) => Promise<T[]>;
};

/**
 * Apply pending migrations, each in its own transaction, recorded in schema_migrations.
 * Safe to call from many processes at once on real Postgres (advisory lock).
 */
export async function migrate(raw: RawSql, opts: { lock?: boolean } = {}) {
  if (opts.lock) await raw.exec("SELECT pg_advisory_lock(727001)");
  try {
    await raw.exec(
      "CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    const done = new Set((await raw.query<{ id: string }>("SELECT id FROM schema_migrations")).map((r) => r.id));
    for (const m of MIGRATIONS) {
      if (done.has(m.id)) continue;
      await raw.exec(`BEGIN;\n${m.sql}\nINSERT INTO schema_migrations (id) VALUES ('${m.id}');\nCOMMIT;`);
    }
  } catch (err) {
    await raw.exec("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    if (opts.lock) await raw.exec("SELECT pg_advisory_unlock(727001)");
  }
}

const monthStart = (d: Date, add: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + add, 1));
const ym = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

/**
 * Monthly partitions of the activity table from last month to `ahead` months out (agent clocks can
 * run ahead in the demo). Rows outside them land in activity_default. Old months can later be
 * detached and archived with ALTER TABLE activity DETACH PARTITION activity_YYYYMM.
 */
export async function ensureActivityPartitions(db: Db, ahead = 3, now = new Date()) {
  for (let i = -1; i <= ahead; i++) {
    const from = monthStart(now, i);
    const to = monthStart(now, i + 1);
    const name = `activity_${ym(from)}`;
    try {
      await db.execute(
        sql.raw(
          `CREATE TABLE IF NOT EXISTS ${name} PARTITION OF activity FOR VALUES FROM ('${from.toISOString()}') TO ('${to.toISOString()}')`,
        ),
      );
    } catch {
      // The default partition already holds rows for this month (e.g. imported data): leave them there.
    }
  }
}
