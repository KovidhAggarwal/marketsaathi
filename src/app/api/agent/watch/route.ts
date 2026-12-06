import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/session";
import { getUser } from "@/lib/db";
import { watchOnce } from "@/agent/watchman";
import { watchAllUsers } from "@/agent/watch-loop";
import { watchStatus as status } from "@/agent/watch-status";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** GET: the Night Watchman's status and what's coming up, for the signed-in owner. */
export async function GET() {
  const user = await getUser(await currentUserId());
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json(await status(user.id));
}

/**
 * POST: "Check now" for the signed-in owner.
 * POST ?all=1 with header x-cron-secret: $AGENT_CRON_SECRET: one watch tick for every business
 * (use this from a cron on serverless hosting, where the in-process loop can't stay alive).
 */
export async function POST(req: NextRequest) {
  if (req.nextUrl.searchParams.get("all") === "1") {
    const secret = process.env.AGENT_CRON_SECRET;
    if (!secret || req.headers.get("x-cron-secret") !== secret) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const results = await watchAllUsers();
    return NextResponse.json({ ok: true, users: Object.keys(results).length, results });
  }
  const user = await getUser(await currentUserId());
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const res = await watchOnce(user.id, { manual: true });
  return NextResponse.json({ ...res, status: await status(user.id) });
}
