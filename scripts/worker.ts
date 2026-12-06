// `npm run worker` — a standalone job worker (pools + scheduler clock).
//   WORKER_POOLS=ai=4,media=1,publish=2   slots per pool (default ai=2,media=1,publish=1)
//   WORKER_CLOCK=0                        don't compete for the scheduler clock lease
//   --drain                               run until the queue is empty, then exit (CI, one-off backfills)
// Needs DATABASE_URL (shared Postgres) when the web app runs at the same time: a PGlite folder can
// only be opened by ONE process. Locally, `npm run dev` already runs an in-process worker.
import { closeDb, dbDriver } from "@/lib/db/client";
import { poolsFromEnv, Worker } from "@/agent/worker";
import { queueStats } from "@/lib/jobs/queue";

async function main() {
  const drain = process.argv.includes("--drain");
  const driver = await dbDriver();
  if (driver === "pglite" && !drain) {
    console.warn("[worker] Using local PGlite (no DATABASE_URL). Don't run `npm run dev` at the same time: one process per PGlite folder.");
  }
  const w = new Worker({ pools: poolsFromEnv(), clock: process.env.WORKER_CLOCK !== "0" && !drain });
  if (drain) {
    const n = await w.drain();
    console.log(`[worker] drained ${n} job(s).`, await queueStats());
    await closeDb();
    return;
  }
  await w.start();
  const stop = async () => {
    console.log("[worker] stopping after current jobs...");
    await w.stop();
    await closeDb();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
