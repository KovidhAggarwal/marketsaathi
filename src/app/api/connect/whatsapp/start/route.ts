import { NextResponse, type NextRequest } from "next/server";
import { userExists } from "@/lib/db";
import { createOAuthState } from "@/lib/meta/accounts";
import { metaMode, requestOrigin } from "@/lib/meta/config";
import { currentUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Practice "Connect WhatsApp" (mock). Live mode opens Meta's Embedded Signup popup in the browser instead. */
export async function GET(req: NextRequest) {
  const id = await currentUserId();
  if (!id || !(await userExists(id))) return NextResponse.redirect(new URL("/start", requestOrigin(req)));
  if (metaMode() !== "mock") return NextResponse.redirect(new URL("/connections", requestOrigin(req)));
  const state = await createOAuthState(id, "whatsapp");
  return NextResponse.redirect(new URL(`/connections/practice-login?kind=whatsapp&state=${state}`, requestOrigin(req)));
}
