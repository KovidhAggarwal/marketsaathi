import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/session";
import { getUser } from "@/lib/db";
import { getFeed } from "@/agent/runtime/feed";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getUser(await currentUserId());
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json(await getFeed(user.id));
}
