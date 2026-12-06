import { AsyncLocalStorage } from "node:async_hooks";
import path from "path";
import { sql, type SQL } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { ensureActivityPartitions, migrate, type RawSql } from "./migrate";

// ONE database handle for the whole process.
//  - DATABASE_URL set  -> real Postgres through a `pg` pool (production, staging, many workers).
//  - otherwise         -> PGlite: Postgres compiled to WASM, running inside this Node process,
//                         stored in PGLITE_DIR (default data/pglite). Free, no install, no account.
//  - under vitest       -> a fresh in-memory PGlite per test (see useTempDb in src/test/fixtures.ts).
// The rest of the app only sees Drizzle + plain SQL, so moving to hosted Postgres is a config change.

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

type Handle = { db: Db; close: () => Promise<void>; driver: "pglite" | "pg"; key: string };
type G = {
  __msDb?: { key: string; ready: Promise<Handle> };
  __msDbTemplate?: Promise<Blob>;
  __msDbAls?: AsyncLocalStorage<Db>;
};
const g = globalThis as unknown as G;
const als = (g.__msDbAls ??= new AsyncLocalStorage<Db>());

function wantedKey(): string {
  if (process.env.DATABASE_URL) return `pg:${process.env.DATABASE_URL}`;
  if (process.env.MS_TEST_DB) return `test:${process.env.MS_TEST_DB}`;
  return `pglite:${pgliteDir()}`;
}

export function pgliteDir() {
  return path.resolve(process.env.PGLITE_DIR ?? path.join(process.cwd(), "data", "pglite"));
}

async function openPg(url: string): Promise<Handle> {
  const { Pool } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const pool = new Pool({ connectionString: url, max: Number(process.env.DB_POOL_SIZE) || 10 });
  const db = drizzle(pool, { schema }) as unknown as Db;
  const conn = await pool.connect();
  try {
    await migrate(
      {
        exec: async (text) => void (await conn.query(text)),
        query: async <T,>(text: string) => (await conn.query(text)).rows as T[],
      },
      { lock: true },
    );
  } finally {
    conn.release();
  }
  await ensureActivityPartitions(db);
  return { db, driver: "pg", key: `pg:${url}`, close: () => pool.end() };
}

type PGliteLike = { exec: (q: string) => Promise<unknown>; query: <T>(q: string) => Promise<{ rows: T[] }> };
const pgliteRaw = (client: PGliteLike): RawSql => ({
  exec: async (text) => void (await client.exec(text)),
  query: async <T,>(text: string) => (await client.query<T>(text)).rows,
});

/** A migrated empty database, dumped once per process so each test can start from a copy fast. */
async function testTemplate(): Promise<Blob> {
  g.__msDbTemplate ??= (async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const client = await PGlite.create();
    await migrate(pgliteRaw(client));
    const blob = await client.dumpDataDir("none");
    await client.close();
    return blob;
  })();
  return g.__msDbTemplate;
}

async function openPglite(key: string): Promise<Handle> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const test = key.startsWith("test:");
  // PGlite only creates the last folder, so make data/ first (a fresh checkout has none).
  if (!test) (await import("fs")).mkdirSync(path.dirname(pgliteDir()), { recursive: true });
  const client = test
    ? await PGlite.create({ loadDataDir: await testTemplate() })
    : await PGlite.create(pgliteDir());
  const db = drizzle(client, { schema }) as unknown as Db;
  await migrate(pgliteRaw(client));
  if (!test) await ensureActivityPartitions(db);
  return { db, driver: "pglite", key, close: () => client.close() };
}

async function handle(): Promise<Handle> {
  const key = wantedKey();
  const cur = g.__msDb;
  if (cur && cur.key === key) return cur.ready;
  if (cur && key.startsWith("test:") && cur.key.startsWith("test:") && process.env.MS_TEST_DB_MODE !== "instance") {
    // A new test wants an empty database. Booting a WASM Postgres costs ~2 s, so by default we
    // wipe every table of the previous test's instance instead (same isolation, ~20 ms).
    // MS_TEST_DB_MODE=instance gives every test a brand-new PGlite instead.
    const ready = cur.ready.then(async (h) => {
      await resetDatabase(h.db);
      return { ...h, key };
    });
    g.__msDb = { key, ready };
    return ready;
  }
  if (cur) {
    // Switched database: close the previous one in the background.
    cur.ready.then((h) => h.close()).catch(() => undefined);
  }
  const ready = key.startsWith("pg:") ? openPg(process.env.DATABASE_URL!) : openPglite(key);
  g.__msDb = { key, ready };
  ready.catch(() => {
    if (g.__msDb?.ready === ready) g.__msDb = undefined;
  });
  return ready;
}

/** Empty every table (tests only). */
async function resetDatabase(d: Db) {
  const r = (await d.execute(
    sql.raw(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ('schema_migrations')
      AND tablename NOT LIKE 'activity\_%'`),
  )) as unknown as { rows: { tablename: string }[] };
  const names = r.rows.map((x) => `"${x.tablename}"`).join(", ");
  if (names) await d.execute(sql.raw(`TRUNCATE ${names} RESTART IDENTITY CASCADE`));
}

/** The current executor: the open transaction if called inside withTx(), else the shared handle. */
export async function db(): Promise<Db> {
  return als.getStore() ?? (await handle()).db;
}

export async function dbDriver(): Promise<"pglite" | "pg"> {
  return (await handle()).driver;
}

/**
 * Run fn in one transaction. Every db() call made inside fn (even deep in other modules) joins it,
 * which also prevents self-deadlock on PGlite's single connection. Nested calls reuse the outer one.
 */
export async function withTx<T>(fn: (tx: Db) => Promise<T>, opts: { readOnly?: boolean } = {}): Promise<T> {
  const open = als.getStore();
  if (open) return fn(open);
  const base = (await handle()).db;
  return base.transaction(
    (tx) => als.run(tx as unknown as Db, () => fn(tx as unknown as Db)),
    opts.readOnly ? { isolationLevel: "repeatable read", accessMode: "read only" } : undefined,
  );
}

/** Plain SQL that returns rows, on either driver. */
export async function rows<T = Record<string, unknown>>(q: SQL): Promise<T[]> {
  const res = (await (await db()).execute(q)) as unknown as { rows: T[] };
  return res.rows;
}

/** Close the shared handle (scripts and tests). */
export async function closeDb() {
  const cur = g.__msDb;
  g.__msDb = undefined;
  if (cur) await (await cur.ready).close();
}
