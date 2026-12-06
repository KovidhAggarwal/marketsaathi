import { NextResponse, type NextRequest } from "next/server";
import { userExists } from "@/lib/db";
import { createOAuthState } from "@/lib/meta/accounts";
import { liveConfig, metaMode, publicBaseUrl, requestOrigin } from "@/lib/meta/config";
import { loginDialogUrl } from "@/lib/meta/live";
import { currentUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * "Connect with Facebook". Live: Facebook Login for Business (config_id) with a one-use CSRF state.
 * Mock (default): the clearly labelled practice login inside MarketSaathi. We never see a password.
 */
export async function GET(req: NextRequest) {
  const id = await currentUserId();
  if (!id || !(await userExists(id))) return NextResponse.redirect(new URL("/start", requestOrigin(req)));
  const state = await createOAuthState(id, "meta");
  if (metaMode() === "mock") {
    return NextResponse.redirect(new URL(`/connections/practice-login?kind=meta&state=${state}`, requestOrigin(req)));
  }
  const cfg = liveConfig();
  if (!cfg.ok) return NextResponse.redirect(new URL(`/connections?error=${encodeURIComponent("Meta app not set up yet")}`, requestOrigin(req)));
  const redirectUri = `${publicBaseUrl(requestOrigin(req))}/api/connect/meta/callback`;
  return NextResponse.redirect(loginDialogUrl(cfg.cfg, redirectUri, state));
}
