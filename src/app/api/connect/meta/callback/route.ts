import { NextResponse, type NextRequest } from "next/server";
import { consumeOAuthState } from "@/lib/meta/accounts";
import { publicBaseUrl, requestOrigin } from "@/lib/meta/config";
import { connectMetaFromCode } from "@/lib/meta/connect";
import { currentUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Facebook Login for Business redirect (live mode): check state, exchange the code server-side, save sealed. */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const back = (q: string) => NextResponse.redirect(new URL(`/connections?${q}`, requestOrigin(req)));
  if (p.get("error")) return back(`error=${encodeURIComponent("You closed the Facebook window. Try again when ready.")}`);
  const state = p.get("state") ?? "";
  const code = p.get("code") ?? "";
  const businessId = await consumeOAuthState(state, "meta");
  if (!businessId || businessId !== (await currentUserId()) || !code) {
    return back(`error=${encodeURIComponent("That login link expired. Please tap Connect again.")}`);
  }
  try {
    await connectMetaFromCode(businessId, code, `${publicBaseUrl(requestOrigin(req))}/api/connect/meta/callback`);
    return back("connected=meta");
  } catch (err) {
    console.error("[meta connect]", err instanceof Error ? err.message : err);
    return back(`error=${encodeURIComponent("Facebook did not finish connecting. Please try again.")}`);
  }
}
