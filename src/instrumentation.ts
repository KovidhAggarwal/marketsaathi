// Runs once when the Next.js server starts.
// Starts an IN-PROCESS worker (job pools + scheduler clock) so `npm run dev` just works on one
// machine. In production run `npm run worker` as separate processes and set WORKER_IN_PROCESS=0.
// Keep the NEXT_RUNTIME check exactly in this form so the Node-only code is left out of the edge bundle.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.WORKER_IN_PROCESS === "0" || process.env.WATCHMAN === "off") return;
    const { startInProcessWorker } = await import("./agent/worker");
    const { poolsFromEnv } = await import("./agent/worker");
    await startInProcessWorker({ pools: poolsFromEnv(process.env.WORKER_POOLS ?? "ai=2,media=1,publish=1") });
  }
}
