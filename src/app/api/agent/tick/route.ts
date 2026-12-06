import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/session";
import { getUser, readDB } from "@/lib/db";
import { runAgentNow } from "@/agent/scheduler";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * POST /api/agent/tick
 * - Normal: runs the agent once for the signed-in user (cookie).
 * - Cron: header `x-cron-secret: $AGENT_CRON_SECRET` + `?all=1` runs every user, one after another.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.AGENT_CRON_SECRET;
  const wantsAll = req.nextUrl.searchParams.get("all") === "1";

  if (wantsAll) {
    if (!secret || req.headers.get("x-cron-secret") !== secret) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const db = await readDB();
    const results: Record<string, string> = {};
    for (const id of Object.keys(db.users)) {
      const out = await runAgentNow(id);
      results[id] = out.ok ? out.report.summary : `${out.reason}: ${out.summary}`;
    }
    return NextResponse.json({ ok: true, users: Object.keys(results).length, results });
  }

  const user = await getUser(await currentUserId());
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const out = await runAgentNow(user.id);
  if (out.ok) return NextResponse.json({ ok: true, summary: out.report.summary, steps: out.report.steps });
  return NextResponse.json({ ok: false, reason: out.reason, summary: out.summary }, { status: out.reason === "busy" ? 409 : 200 });
}
