// Runs once when the Next.js server starts.
// 1. Opens the database (runs migrations) and, the first time, imports the old data/db.json.
// 2. Starts an IN-PROCESS worker (job pools + scheduler clock) so `npm run dev` just works on one
//    machine. In production run `npm run worker` as separate processes and set WORKER_IN_PROCESS=0.
// Keep the NEXT_RUNTIME check exactly in this form so the Node-only code is left out of the edge bundle.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { autoImportLegacyJson } = await import("./lib/db/import-json");
    try {
      const imported = await autoImportLegacyJson();
      if (imported) console.log(`[db] Imported ${imported.users} business(es) from ${imported.file} into Postgres.`);
    } catch (err) {
      console.error("[db] Could not import data/db.json:", err);
    }
    if (process.env.WORKER_IN_PROCESS === "0" || process.env.WATCHMAN === "off") return;
    const { startInProcessWorker, poolsFromEnv } = await import("./agent/worker");
    await startInProcessWorker({ pools: poolsFromEnv(process.env.WORKER_POOLS ?? "ai=2,media=1,publish=1") });
  }
}
