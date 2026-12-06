import { localISODate } from "@/lib/festivals";
import { enqueue, PRIORITY } from "@/lib/jobs/queue";

/**
 * A new business just finished onboarding: look around its city right away (the Watchman's first
 * check, which also scans the city if nobody there has today) and, like the old always-on loop,
 * run the first daily routine a little later. Both are jobs, so the web request returns at once.
 */
export async function onBusinessCreated(businessId: string) {
  const day = localISODate(new Date());
  await enqueue({ type: "wake_business", businessId, priority: PRIORITY.owner, idempotencyKey: `welcome:${businessId}` });
  if (process.env.DAILY_AUTORUN !== "0" && process.env.WATCH_AUTORUN !== "0") {
    await enqueue({
      type: "daily_routine",
      businessId,
      runAt: new Date(Date.now() + (Number(process.env.FIRST_ROUTINE_DELAY_MIN ?? 15)) * 60_000),
      idempotencyKey: `daily:${businessId}:${day}`,
    });
  }
}
