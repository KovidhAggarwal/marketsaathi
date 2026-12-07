import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getAutopilot } from "@/lib/store/autopilot";
import { DEFAULT_SETUP } from "@/lib/meta/coach";
import { metaMode } from "@/lib/meta/config";
import { practiceMetaLogin, practiceWhatsAppLogin } from "../actions";
import { Icon } from "@/components/ui";

// PRACTICE login (META_MODE=mock). Looks like a permission window so the owner learns what Meta will ask,
// but it is clearly labelled as MarketSaathi practice: no Facebook, no password field, nothing sent anywhere.

function Tick({ name, label, hint, checked }: { name: string; label: string; hint?: string; checked: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 transition-colors hover:border-line-strong">
      <input type="checkbox" name={name} defaultChecked={checked} className="mt-1 h-4 w-4 accent-[var(--brand)]" />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}

export default async function PracticeLogin({ searchParams }: { searchParams: Promise<{ kind?: string; state?: string }> }) {
  const { kind, state } = await searchParams;
  if (metaMode() !== "mock") redirect("/connections");
  const user = await requireUser();
  if (!state) redirect("/connections");
  const s = await getAutopilot(user.id);
  const setup = s.publishing.setup ?? DEFAULT_SETUP;
  const hi = setup.lang === "hi";
  const L = (en: string, h: string) => (hi ? h : en);
  const name = user.chosenName ?? user.onboarding.businessName;
  const a = setup.answers;

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-accent/60 bg-accent-soft px-4 py-2 text-center text-sm font-semibold text-accent">
        <Icon name="shield" size={16} className="shrink-0" /> {L("PRACTICE LOGIN — this is MarketSaathi, not Facebook", "PRACTICE LOGIN — yeh MarketSaathi hai, Facebook nahi")}
      </div>

      {kind === "whatsapp" ? (
        <form action={practiceWhatsAppLogin} className="card space-y-4 p-6">
          <input type="hidden" name="state" value={state} />
          <h1 className="flex items-center gap-2 font-display text-xl font-semibold"><Icon name="whatsapp" size={20} className="shrink-0 text-ok" /> {L("Connect WhatsApp to MarketSaathi", "WhatsApp ko MarketSaathi se jodiye")}</h1>
          <p className="text-sm text-muted">
            {L(
              "In the real window Meta asks the same things. Meta sends the OTP to your phone; MarketSaathi never sees it.",
              "Asli window mein Meta yahi poochta hai. OTP Meta aapke phone par bhejta hai; MarketSaathi use kabhi nahi dekhta.",
            )}
          </p>
          <label className="block space-y-1">
            <span className="text-sm font-medium">{L("Business display name", "Business ka naam")}</span>
            <input className="input" name="displayName" defaultValue={name} required />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">{L("Shop WhatsApp number", "Dukaan ka WhatsApp number")}</span>
            <input className="input" name="phone" inputMode="tel" placeholder="98765 43210" required />
          </label>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{L("This number…", "Yeh number…")}</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="coexistence" value="keep" defaultChecked={a.whatsapp_app !== "skip"} />
              {L("already has the WhatsApp Business app (keep using it)", "par pehle se WhatsApp Business app hai (chalate rahiye)")}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="coexistence" value="new" defaultChecked={a.whatsapp_app === "skip"} />
              {L("is new, only for the agent", "naya hai, sirf agent ke liye")}
            </label>
          </fieldset>
          <label className="block space-y-1">
            <span className="text-sm font-medium">{L("OTP (practice: type any 6 digits)", "OTP (practice: koi bhi 6 ank daaliye)")}</span>
            <input className="input" name="otp" inputMode="numeric" maxLength={6} placeholder="123456" required />
          </label>
          <Tick name="addedCard" checked={false} label={L("I added a card for WhatsApp offers", "WhatsApp offers ke liye card jod diya")} hint={L("Optional. Replies work without it.", "Zaroori nahi. Replies bina card ke chalte hain.")} />
          <div className="flex gap-2">
            <button className="btn btn-primary" name="decision" value="ok">
              {L("Continue", "Continue")}
            </button>
            <button className="btn btn-ghost" name="decision" value="cancel" formNoValidate>
              {L("Cancel", "Cancel")}
            </button>
          </div>
        </form>
      ) : (
        <form action={practiceMetaLogin} className="card space-y-4 p-6">
          <input type="hidden" name="state" value={state} />
          <h1 className="flex items-center gap-2 font-display text-xl font-semibold"><Icon name="facebook" size={20} className="shrink-0 text-info" /> {L("MarketSaathi wants to manage your business", "MarketSaathi aapka business manage karna chahta hai")}</h1>
          <p className="text-sm text-muted">
            {L(
              "Facebook's real window shows these choices. Leave every tick on so your agent can do its job. You can untick some here to see how the coach catches it.",
              "Facebook ki asli window yeh choices dikhati hai. Saare tick on rakhiye taaki agent kaam kar sake. Yahan kuch untick karke dekhiye coach kaise pakadta hai.",
            )}
          </p>
          <label className="block space-y-1">
            <span className="text-sm font-medium">{L("Your Facebook Page", "Aapka Facebook Page")}</span>
            <input className="input" name="pageName" defaultValue={name} />
          </label>
          <Tick name="sharePage" checked={a.page !== "skip"} label={L("Share this Page", "Yeh Page share kariye")} />
          <Tick
            name="instagramLinked"
            checked={a.instagram === "have" || a.instagram === "done"}
            label={L("Instagram professional account is linked to this Page", "Instagram professional account is Page se juda hai")}
            hint={L("Untick if you have not done step 3 yet.", "Agar step 3 nahi kiya to untick kariye.")}
          />
          <label className="block space-y-1">
            <span className="text-sm font-medium">Instagram</span>
            <input className="input" name="instagramUsername" placeholder={`@${name.toLowerCase().replace(/[^a-z0-9]+/g, "")}`} />
          </label>
          <Tick name="shareAdAccount" checked={setup.wantsAds !== false} label={L("Share your ad account", "Apna ad account share kariye")} />
          <Tick name="adPayment" checked={a.ads_payment === "done" || a.ads_payment === "have"} label={L("Ad account has a payment method (UPI/card)", "Ad account mein payment method hai (UPI/card)")} />
          <Tick
            name="allPermissions"
            checked
            label={L("Allow: post, reply to messages and comments, run ads, read insights", "Allow: post, messages aur comments ka reply, ads, insights")}
          />
          <div className="flex gap-2">
            <button className="btn btn-primary" name="decision" value="ok">
              {L("Continue", "Continue")}
            </button>
            <button className="btn btn-ghost" name="decision" value="cancel">
              {L("Cancel", "Cancel")}
            </button>
          </div>
        </form>
      )}
      <p className="text-center text-xs text-muted">
        <Link href="/connections" className="underline">
          {L("Back to Connections", "Connections par wapas")}
        </Link>
      </p>
    </div>
  );
}
