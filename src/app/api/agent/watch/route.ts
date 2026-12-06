import { NextResponse, type NextRequest } from "next/server";
import { sql } from "drizzle-orm";
import { currentUserId } from "@/lib/session";
import { rows, userExists } from "@/lib/db";
import { ownerWatchNow } from "@/agent/owner";
import { watchStatus as status } from "@/agent/watch-status";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** GET: the Night Watchman's status and what's coming up, for the signed-in owner. */
export async function GET() {
  const id = await currentUserId();
  if (!(await userExists(id))) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json(await status(id!));
}

/**
 * POST: "Check now" for the signed-in owner (queued as a wake_business job, result awaited).
 * POST ?all=1 with header x-cron-secret: $AGENT_CRON_SECRET: queue a City Scout scan of every city
 * now (each scan wakes only the businesses a new signal matters to).
 */
export async function POST(req: NextRequest) {
  if (req.nextUrl.searchParams.get("all") === "1") {
    const secret = process.env.AGENT_CRON_SECRET;
    if (!secret || req.headers.get("x-cron-secret") !== secret) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const stamp = new Date().toISOString().slice(0, 16);
    const queued = await rows(sql`
      INSERT INTO jobs (type, pool, city_key, idempotency_key)
      SELECT 'scout_city', 'ai', city_key, 'scout:' || city_key || ':manual:' || ${stamp} FROM cities WHERE businesses > 0
      ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`);
    return NextResponse.json({ ok: true, cities: queued.length });
  }
  const id = await currentUserId();
  if (!(await userExists(id))) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const res = await ownerWatchNow(id!);
  return NextResponse.json({ ...res, status: await status(id!) });
}
