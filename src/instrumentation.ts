// Runs once when the Next.js server starts. Starts the always-on Night Watchman loop.
// Set WATCHMAN=off to disable (e.g. on serverless hosting, where a cron calls /api/agent/watch instead).
// Keep the NEXT_RUNTIME check exactly in this form so the Node-only code is left out of the edge bundle.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.WATCHMAN === "off") return;
    const { startWatchLoop } = await import("./agent/watch-loop");
    startWatchLoop();
  }
}
