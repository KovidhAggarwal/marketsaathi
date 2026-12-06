import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentUserId } from "@/lib/session";
import { getUser } from "@/lib/db";
import { MAX_FAST_FORWARD_DAYS } from "@/agent/scheduler";
import { ownerFastForward } from "@/agent/owner";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Body = z.object({ days: z.coerce.number().int().min(1).max(MAX_FAST_FORWARD_DAYS).default(1) });

/** POST /api/agent/fast-forward {days} — demo: skip ahead N days, running the agent each day (as a worker job). */
export async function POST(req: NextRequest) {
  const user = await getUser(await currentUserId());
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ ok: false, summary: "Pick between 1 and 14 days." }, { status: 400 });
  const res = await ownerFastForward(user.id, parsed.data.days);
  return NextResponse.json({ ok: res.ok, days: res.days, summary: res.summary }, { status: 200 });
}
