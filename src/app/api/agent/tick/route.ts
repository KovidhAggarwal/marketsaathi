import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/session";
import { userExists } from "@/lib/db";
import { ownerRunNow } from "@/agent/owner";
import { clockTick } from "@/agent/clock";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * POST /api/agent/tick
 * - Normal: "Run now" for the signed-in owner. Queued as a run_now job; a worker runs it and we
 *   wait for the result (the web app itself never runs the agent).
 * - Cron: header `x-cron-secret: $AGENT_CRON_SECRET` + `?all=1` runs one scheduler clock tick
 *   (enqueues due city scouts, daily routines and publishing). Use it where no worker holds the clock.
 */
export async function POST(req: NextRequest) {
  if (req.nextUrl.searchParams.get("all") === "1") {
    const secret = process.env.AGENT_CRON_SECRET;
    if (!secret || req.headers.get("x-cron-secret") !== secret) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const report = await clockTick("cron");
    return NextResponse.json({ ok: true, report: report ?? "another worker holds the clock" });
  }

  const id = await currentUserId();
  if (!(await userExists(id))) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const out = await ownerRunNow(id!);
  if (out.ok) return NextResponse.json({ ok: true, summary: out.report.summary, steps: out.report.steps });
  return NextResponse.json({ ok: false, reason: out.reason, summary: out.summary }, { status: out.reason === "busy" ? 409 : 200 });
}
