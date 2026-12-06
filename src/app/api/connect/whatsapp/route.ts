import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { consumeOAuthState } from "@/lib/meta/accounts";
import { metaMode } from "@/lib/meta/config";
import { connectWhatsAppFromSignup } from "@/lib/meta/connect";
import { currentUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

const Body = z.object({
  state: z.string().min(1),
  code: z.string().min(1),
  wabaId: z.string().min(1),
  phoneNumberId: z.string().min(1),
  coexistence: z.boolean().default(false),
});

/** WhatsApp Embedded Signup finished in the browser (live mode): exchange the code and save sealed. */
export async function POST(req: NextRequest) {
  if (metaMode() !== "live") return NextResponse.json({ error: "Practice mode uses the practice login" }, { status: 400 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { state, ...input } = parsed.data;
  const businessId = await consumeOAuthState(state, "whatsapp");
  if (!businessId || businessId !== (await currentUserId())) return NextResponse.json({ error: "Expired, try again" }, { status: 403 });
  try {
    const assets = await connectWhatsAppFromSignup(businessId, input);
    return NextResponse.json({ ok: true, phone: assets.displayPhone });
  } catch (err) {
    console.error("[whatsapp connect]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "WhatsApp did not finish connecting. Please try again." }, { status: 502 });
  }
}
