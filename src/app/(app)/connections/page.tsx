import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getAutopilot } from "@/lib/store/autopilot";
import { ActionButton } from "@/components/ActionButton";
import { CONNECTIONS } from "@/connectors";
import { formatIst } from "@/connectors/ist";
import { getAccount } from "@/lib/meta/accounts";
import { allGreen, metaChecks, whatsappChecks, type Check } from "@/lib/meta/checks";
import { coachView, nextStep, progressCount, t, DEFAULT_SETUP } from "@/lib/meta/coach";
import { META_GRAPH_VERSION, liveConfig, metaMode } from "@/lib/meta/config";
import { MARKETPLACE_CREATE_URL, marketplaceListing } from "@/lib/meta/marketplace";
import { CoachStepCard } from "@/components/publishing/connect/CoachStepCard";
import { CopyButton } from "@/components/publishing/connect/CopyButton";
import { WhatsAppSignupButton } from "@/components/publishing/connect/WhatsAppSignupButton";
import {
  checkAgain,
  connectSimulated,
  disconnect,
  disconnectMeta,
  disconnectWhatsApp,
  sendPracticeMessage,
  setCoachLang,
} from "./actions";

const MODE_TEXT = {
  approve_all: { en: "asks you before every post, reply and ad", hi: "har post, reply aur ad se pehle aapse poochta hai" },
  auto_posts: { en: "posts and replies by itself, asks you before ads and WhatsApp offers", hi: "post aur reply khud karta hai, ads aur WhatsApp offers se pehle poochta hai" },
  full_auto: { en: "posts, replies and runs ads by itself, always inside your budget caps", hi: "post, reply aur ads khud karta hai, hamesha aapki budget limit ke andar" },
} as const;

function Ticks({ checks }: { checks: Check[] }) {
  return (
    <ul className="space-y-1 text-sm">
      {checks.map((c) => (
        <li key={c.id} className="flex gap-2">
          <span aria-hidden>{c.ok ? "✅" : c.optional ? "➖" : "❌"}</span>
          <span>
            <span className={c.ok ? "" : c.optional ? "text-muted" : "font-medium"}>{c.label}</span>
            {!c.ok && c.fix && <span className="block text-xs text-muted">{c.fix}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default async function ConnectionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const state = await getAutopilot(user.id);
  const setup = state.publishing.setup ?? DEFAULT_SETUP;
  const lang = setup.lang;
  const hi = lang === "hi";
  const [meta, wa] = await Promise.all([getAccount(user.id, "meta"), getAccount(user.id, "whatsapp")]);
  const mChecks = metaChecks(meta, { wantsAds: setup.wantsAds });
  const wChecks = whatsappChecks(wa);
  const view = coachView(setup, [...mChecks, ...wChecks]);
  const { done, total } = progressCount(view);
  const next = nextStep(view);
  const mode = metaMode();
  const live = liveConfig();
  const practice = mode === "mock";
  const settings = state.core.settings;
  const listing = marketplaceListing(user);
  const google = CONNECTIONS.find((c) => c.key === "google")!;
  const googleConn = state.publishing.connections.find((c) => c.key === "google");
  const setupSteps = view.filter((v) => v.step.kind === "setup");
  const L = (en: string, hiText: string) => (hi ? hiText : en);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">🔌 {L("Connect your accounts", "Apne accounts jodiye")}</h1>
          <p className="mt-1 text-muted">
            {L(
              "Set up Facebook, Instagram, WhatsApp and ads once. Then your agent posts, replies and runs ads for you.",
              "Facebook, Instagram, WhatsApp aur ads ek baar set kariye. Phir aapka agent aapke liye post, reply aur ads karega.",
            )}
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1 text-sm" role="group" aria-label="Language">
          <ActionButton action={setCoachLang.bind(null, "en")} variant={hi ? "ghost" : "primary"} pendingText="…">
            English
          </ActionButton>
          <ActionButton action={setCoachLang.bind(null, "hi")} variant={hi ? "primary" : "ghost"} pendingText="…">
            Hinglish
          </ActionButton>
        </div>
      </header>

      {sp.connected && (
        <p className="rounded-lg border border-ok/40 bg-ok/10 px-4 py-3 text-sm">
          🎉 {sp.connected === "whatsapp" ? L("WhatsApp is connected.", "WhatsApp jud gaya.") : L("Facebook is connected.", "Facebook jud gaya.")}{" "}
          {L("See the green ticks below.", "Neeche hare tick dekhiye.")}
        </p>
      )}
      {sp.error && <p className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">{sp.error}</p>}

      {practice ? (
        <div className="rounded-lg border border-accent/40 bg-accent/10 px-4 py-3 text-sm">
          <b>{L("Practice mode.", "Practice mode.")}</b>{" "}
          {L(
            "“Connect” opens a practice login inside MarketSaathi (not Facebook). Nothing is really posted, sent or spent. Everything else works exactly like the real thing, so you can learn the steps now.",
            "“Connect” MarketSaathi ke andar practice login kholta hai (Facebook nahi). Kuch bhi sach mein post, send ya kharch nahi hota. Baaki sab bilkul asli jaisa chalta hai, taaki aap abhi steps seekh lein.",
          )}
        </div>
      ) : (
        !live.ok && (
          <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
            Live mode is on but the Meta app is not configured: {live.missing.join(", ")}. See docs/META-CONNECT.md §8.
          </div>
        )
      )}

      {/* Progress + chat coach */}
      <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-56 flex-1">
          <p className="font-semibold">
            {L("Setup progress", "Setup progress")}: {done} / {total}
          </p>
          <div className="mt-2 h-2 rounded-full bg-line">
            <div className="h-2 rounded-full bg-ok" style={{ width: `${Math.round((done / total) * 100)}%` }} />
          </div>
          <p className="mt-2 text-sm text-muted">
            {next
              ? `${L("Next", "Agla")}: ${t(next.step.title, lang)}`
              : L("All set! Your agent can work on its own now.", "Sab ho gaya! Ab aapka agent khud kaam kar sakta hai.")}
          </p>
        </div>
        <Link href="/connections/coach" className="btn btn-primary">
          💬 {L("Guide me one question at a time", "Ek-ek sawaal karke samjhaiye")}
        </Link>
      </section>

      {/* Step 1–5: things only the owner can do on Meta */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          {L("Things only you can do (about 20 minutes)", "Yeh sirf aap kar sakte hain (lagbhag 20 minute)")}
        </h2>
        <p className="text-sm text-muted">
          {L(
            "Meta does not allow any app to create accounts for you. We show you each screen; you tap. We never ask for your password.",
            "Meta kisi app ko aapke liye account banane nahi deta. Hum har screen dikhayenge; aap tap kariye. Hum kabhi password nahi maangte.",
          )}
        </p>
        {setupSteps.map((v, i) => (
          <CoachStepCard
            key={v.step.id}
            step={v.step}
            index={i}
            status={v.status}
            fix={v.fix}
            lang={lang}
            open={next?.step.id === v.step.id}
          />
        ))}
      </section>

      {/* One-tap connects */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card flex flex-col gap-3 p-5">
          <div className="flex items-center gap-3">
            <span className="text-3xl" aria-hidden>
              🔗
            </span>
            <div>
              <p className="font-semibold">{L("Facebook, Instagram and ads", "Facebook, Instagram aur ads")}</p>
              <p className={`text-sm ${meta?.status === "active" ? "text-ok" : meta ? "text-red-700" : "text-muted"}`}>
                {meta
                  ? meta.status === "active"
                    ? `● ${L("Connected", "Juda hua")}${meta.simulated ? " (practice)" : ""} · ${L("since", "kab se")} ${formatIst(meta.connectedAt)}`
                    : `● ${L("Needs reconnect", "Dobara jodna hai")}`
                  : `○ ${L("Not connected", "Nahi juda")}`}
              </p>
            </div>
          </div>
          <p className="text-sm text-muted">{t(view.find((v) => v.step.id === "connect_meta")!.step.why, lang)}</p>
          {mChecks.length > 0 && <Ticks checks={mChecks} />}
          <div className="mt-auto flex flex-wrap gap-2">
            {(!meta || meta.status !== "active" || !allGreen(mChecks)) && (
              <a href="/api/connect/meta/start" className="btn btn-primary">
                {meta ? L("Reconnect", "Dobara jodiye") : L("Connect with Facebook", "Facebook se jodiye")}
              </a>
            )}
            {meta && (
              <>
                <ActionButton action={checkAgain.bind(null, undefined)} variant="ghost" pendingText={L("Checking…", "Check ho raha hai…")}>
                  {L("Check again", "Phir se check kariye")}
                </ActionButton>
                <ActionButton action={disconnectMeta} variant="ghost" pendingText="…">
                  {L("Disconnect", "Hataiye")}
                </ActionButton>
              </>
            )}
          </div>
          {practice && meta && !allGreen(mChecks) && (
            <div className="rounded-lg bg-brand-soft p-3 text-xs">
              <p className="mb-2 font-semibold">{L("Practice: pretend you fixed it in Facebook", "Practice: maan lijiye Facebook mein theek kar diya")}</p>
              <div className="flex flex-wrap gap-2">
                {!meta.assets.instagram && (
                  <ActionButton action={checkAgain.bind(null, { instagramLinked: true })} variant="ghost" pendingText="…">
                    {L("I linked Instagram", "Instagram jod diya")}
                  </ActionButton>
                )}
                {meta.assets.adAccount && !meta.assets.adAccount.hasPayment && (
                  <ActionButton action={checkAgain.bind(null, { adPayment: true })} variant="ghost" pendingText="…">
                    {L("I added a payment method", "Payment method jod diya")}
                  </ActionButton>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="card flex flex-col gap-3 p-5">
          <div className="flex items-center gap-3">
            <span className="text-3xl" aria-hidden>
              🟢
            </span>
            <div>
              <p className="font-semibold">WhatsApp</p>
              <p className={`text-sm ${wa?.status === "active" ? "text-ok" : wa ? "text-red-700" : "text-muted"}`}>
                {wa
                  ? wa.status === "active"
                    ? `● ${L("Connected", "Juda hua")}${wa.simulated ? " (practice)" : ""} · ${wa.assets.displayPhone}`
                    : `● ${L("Needs reconnect", "Dobara jodna hai")}`
                  : `○ ${L("Not connected", "Nahi juda")}`}
              </p>
            </div>
          </div>
          <p className="text-sm text-muted">{t(view.find((v) => v.step.id === "connect_whatsapp")!.step.why, lang)}</p>
          {wChecks.length > 0 && <Ticks checks={wChecks} />}
          <p className="text-xs text-muted">
            {L(
              "Replies within 24 hours of a customer's message: free for the first 1,000 a month, then about ₹0.12 each. Offers (templates): about ₹0.86 per message, charged by Meta to your card.",
              "Customer ke message ke 24 ghante ke andar reply: mahine ke pehle 1,000 free, phir lagbhag ₹0.12. Offers (templates): lagbhag ₹0.86 per message, Meta aapke card se leta hai.",
            )}
          </p>
          <div className="mt-auto flex flex-wrap gap-2">
            {(!wa || wa.status !== "active") &&
              (practice ? (
                <a href="/api/connect/whatsapp/start" className="btn btn-primary">
                  {wa ? L("Reconnect WhatsApp", "WhatsApp dobara jodiye") : L("Connect WhatsApp", "WhatsApp jodiye")}
                </a>
              ) : live.ok && live.cfg.waConfigId ? (
                <WhatsAppSignupButton
                  appId={live.cfg.appId}
                  configId={live.cfg.waConfigId}
                  version={META_GRAPH_VERSION}
                  coexistence={setup.answers.whatsapp_app === "have"}
                  label={L("Connect WhatsApp", "WhatsApp jodiye")}
                />
              ) : (
                <p className="text-sm text-muted">WhatsApp signup needs WHATSAPP_ES_CONFIG_ID (Tech Provider).</p>
              ))}
            {wa && (
              <ActionButton action={disconnectWhatsApp} variant="ghost" pendingText="…">
                {L("Disconnect", "Hataiye")}
              </ActionButton>
            )}
          </div>
        </div>
      </section>

      {/* Owner control */}
      <section className="card space-y-2 p-5">
        <h2 className="font-semibold">🛡️ {L("You stay in control", "Control aapke haath mein")}</h2>
        <p className="text-sm">
          {L("Right now your agent", "Abhi aapka agent")} <b>{MODE_TEXT[settings.mode][lang]}</b>.{" "}
          {L("Ads never go above", "Ads kabhi upar nahi jayenge")} <b>₹{settings.adDailyMaxInr}</b> {L("a day", "roz")} / <b>₹{settings.adMonthlyMaxInr}</b>{" "}
          {L("a month", "mahina")}.
        </p>
        <p className="text-sm text-muted">
          {L(
            "Every post, reply, ad and connection change shows up in the Live Feed on your Dashboard. You can pause the agent any time.",
            "Har post, reply, ad aur connection badlav Dashboard ke Live Feed mein dikhta hai. Aap kabhi bhi agent ko rok sakte hain.",
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/settings" className="btn btn-ghost">
            {L("Change what it may do alone", "Badliye woh akele kya kar sakta hai")}
          </Link>
          <Link href="/dashboard" className="btn btn-ghost">
            {L("Open Live Feed", "Live Feed kholiye")}
          </Link>
        </div>
      </section>

      {/* Practice: watch a customer message flow through the real webhook path */}
      {practice && (meta?.assets.page || wa) && (
        <section className="card space-y-3 p-5">
          <h2 className="font-semibold">🧪 {L("Try it: a practice customer writes to you", "Aazmaiye: ek practice customer aapko likhta hai")}</h2>
          <p className="text-sm text-muted">
            {L(
              "This sends a signed message to MarketSaathi exactly the way Meta will. Your agent reads it and replies (or asks you first, per your settings).",
              "Yeh MarketSaathi ko bilkul Meta jaisa signed message bhejta hai. Agent padh kar jawab deta hai (ya settings ke hisaab se pehle aapse poochta hai).",
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {meta?.assets.instagram && (
              <>
                <ActionButton action={sendPracticeMessage.bind(null, "instagram_dm")} variant="ghost" pendingText="…">
                  📸 Instagram DM
                </ActionButton>
                <ActionButton action={sendPracticeMessage.bind(null, "instagram_comment")} variant="ghost" pendingText="…">
                  💬 Instagram comment
                </ActionButton>
              </>
            )}
            {meta?.assets.page && (
              <ActionButton action={sendPracticeMessage.bind(null, "facebook")} variant="ghost" pendingText="…">
                👍 Messenger
              </ActionButton>
            )}
            {wa && (
              <ActionButton action={sendPracticeMessage.bind(null, "whatsapp")} variant="ghost" pendingText="…">
                🟢 WhatsApp
              </ActionButton>
            )}
          </div>
        </section>
      )}

      {/* Marketplace helper */}
      <section className="card space-y-3 p-5">
        <h2 className="font-semibold">🛒 Facebook Marketplace</h2>
        <p className="text-sm text-muted">
          {L(
            "Meta does not let apps post Marketplace listings for shops, so your agent writes the listing and you paste it (about 1 minute). Buyer messages then come to Messenger, where your agent can reply.",
            "Meta apps ko dukaanon ki Marketplace listing post karne nahi deta, isliye agent listing likhta hai aur aap paste karte hain (lagbhag 1 minute). Phir buyers ke message Messenger par aate hain, jahan agent jawab de sakta hai.",
          )}
        </p>
        <pre className="whitespace-pre-wrap rounded-lg bg-brand-soft p-3 text-sm">{listing.text}</pre>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={listing.text} label={L("Copy listing", "Listing copy kariye")} done={L("Copied ✓", "Copy ho gaya ✓")} />
          <a className="btn btn-primary" href={MARKETPLACE_CREATE_URL} target="_blank" rel="noopener noreferrer">
            {L("Open Marketplace", "Marketplace kholiye")} ↗
          </a>
        </div>
        <p className="text-xs text-muted">
          {L("Add your best product photo from Content. Post it from your own Facebook.", "Content se apni sabse achhi photo lagaiye. Apne Facebook se post kariye.")}
        </p>
      </section>

      {/* Google stays as before (practice connect) */}
      <section className="card flex flex-col gap-3 p-5">
        <div className="flex items-center gap-3">
          <span className="text-3xl" aria-hidden>
            {google.icon}
          </span>
          <div>
            <p className="font-semibold">{google.label}</p>
            <p className={`text-sm ${googleConn?.status === "connected" ? "text-ok" : "text-muted"}`}>
              {googleConn?.status === "connected" ? `● Connected (simulated) · ${googleConn.handle}` : "○ Not connected"}
            </p>
          </div>
        </div>
        <p className="text-sm">{google.usedFor}</p>
        <div className="flex gap-2">
          {googleConn?.status === "connected" ? (
            <ActionButton action={disconnect.bind(null, "google")} variant="ghost" pendingText="…">
              Disconnect
            </ActionButton>
          ) : (
            <ActionButton action={connectSimulated.bind(null, "google")} pendingText="…">
              Connect (simulated)
            </ActionButton>
          )}
        </div>
      </section>
    </div>
  );
}
