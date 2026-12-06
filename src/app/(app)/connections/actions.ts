"use server";

import { randomUUID } from "crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/actions";
import { getUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";
import { updateAutopilot } from "@/lib/store/autopilot";
import { agentNow, logActivity } from "@/lib/store/core";
import type { CoachAnswer, CoachStepId, ConnectionKey } from "@/lib/types/publishing";
import { CONNECTIONS, demoHandle } from "@/connectors";
import { consumeOAuthState, createOAuthState, getAccount } from "@/lib/meta/accounts";
import { metaMode, webhookSecret } from "@/lib/meta/config";
import { DEFAULT_SETUP } from "@/lib/meta/coach";
import {
  connectMetaPractice,
  connectWhatsAppPractice,
  disconnectPlatform,
  recheck,
  type PracticeMetaChoice,
} from "@/lib/meta/connect";
import { signBody } from "@/lib/meta/webhooks";

async function userOrThrow() {
  const user = await getUser(await currentUserId());
  if (!user) throw new Error("Please start onboarding first.");
  return user;
}

const fail = (err: unknown, fallback: string): ActionResult => ({
  ok: false,
  error: err instanceof Error ? err.message : fallback,
});

function info(key: ConnectionKey) {
  const i = CONNECTIONS.find((c) => c.key === key);
  if (!i) throw new Error("Unknown connection.");
  return i;
}

/** Practice connect for Google Business Profile (Meta platforms use the coach + practice login). */
export async function connectSimulated(key: ConnectionKey): Promise<ActionResult> {
  try {
    const user = await userOrThrow();
    const i = info(key);
    const handle = demoHandle(user.chosenName ?? user.onboarding.businessName, key);
    await updateAutopilot(user.id, (s) => {
      const now = agentNow(s).toISOString();
      const list = s.publishing.connections;
      const existing = list.find((c) => c.key === key);
      const conn = { key, status: "connected" as const, handle, connectedAt: now, simulated: true };
      if (existing) Object.assign(existing, conn);
      else list.push(conn);
      logActivity(s, {
        kind: "system",
        status: "done",
        title: `Connected ${i.label} (simulated) as ${handle}`,
        detail: "Practice mode: nothing is really posted or spent until the platform approves MarketSaathi.",
        href: "/connections",
      });
    });
    revalidatePath("/connections");
    return { ok: true, message: `${i.label} connected (simulated).` };
  } catch (err) {
    return fail(err, "Could not connect.");
  }
}

export async function disconnect(key: ConnectionKey): Promise<ActionResult> {
  try {
    const user = await userOrThrow();
    const i = info(key);
    await updateAutopilot(user.id, (s) => {
      const c = s.publishing.connections.find((x) => x.key === key);
      if (!c) return;
      c.status = "disconnected";
      logActivity(s, { kind: "system", status: "done", title: `Disconnected ${i.label}`, href: "/connections" });
    });
    revalidatePath("/connections");
    return { ok: true, message: `${i.label} disconnected.` };
  } catch (err) {
    return fail(err, "Could not disconnect.");
  }
}

// ---------------- setup coach ----------------

export async function setCoachAnswer(step: CoachStepId, answer: CoachAnswer | null): Promise<ActionResult> {
  try {
    const user = await userOrThrow();
    await updateAutopilot(user.id, (s) => {
      const setup = (s.publishing.setup ??= { ...DEFAULT_SETUP, answers: {} });
      if (answer) setup.answers[step] = answer;
      else delete setup.answers[step];
      if (step === "ads_payment") setup.wantsAds = answer !== "skip";
    });
    revalidatePath("/connections");
    revalidatePath("/connections/coach");
    return { ok: true };
  } catch (err) {
    return fail(err, "Could not save.");
  }
}

export async function setCoachLang(lang: "en" | "hi"): Promise<ActionResult> {
  try {
    const user = await userOrThrow();
    await updateAutopilot(user.id, (s) => {
      (s.publishing.setup ??= { ...DEFAULT_SETUP, answers: {} }).lang = lang;
    });
    revalidatePath("/connections");
    revalidatePath("/connections/coach");
    return { ok: true };
  } catch (err) {
    return fail(err, "Could not save.");
  }
}

export async function setWantsAds(wantsAds: boolean): Promise<ActionResult> {
  try {
    const user = await userOrThrow();
    await updateAutopilot(user.id, (s) => {
      const setup = (s.publishing.setup ??= { ...DEFAULT_SETUP, answers: {} });
      setup.wantsAds = wantsAds;
      if (!wantsAds) setup.answers.ads_payment = "skip";
      else if (setup.answers.ads_payment === "skip") delete setup.answers.ads_payment;
    });
    revalidatePath("/connections");
    revalidatePath("/connections/coach");
    return { ok: true };
  } catch (err) {
    return fail(err, "Could not save.");
  }
}

// ---------------- practice login (META_MODE=mock) ----------------

const on = (f: FormData, k: string) => f.get(k) === "on";

export async function practiceMetaLogin(formData: FormData) {
  const user = await userOrThrow();
  if (metaMode() !== "mock") throw new Error("Practice login is off in live mode.");
  const businessId = await consumeOAuthState(String(formData.get("state") ?? ""), "meta");
  if (!businessId || businessId !== user.id) redirect(`/connections?error=${encodeURIComponent("That login link expired. Please tap Connect again.")}`);
  if (formData.get("decision") === "cancel") redirect(`/connections?error=${encodeURIComponent("You closed the Facebook window. Try again when ready.")}`);
  const choice: PracticeMetaChoice = {
    pageName: String(formData.get("pageName") || user.chosenName || user.onboarding.businessName),
    sharePage: on(formData, "sharePage"),
    instagramLinked: on(formData, "instagramLinked"),
    instagramUsername: String(formData.get("instagramUsername") ?? "") || undefined,
    shareAdAccount: on(formData, "shareAdAccount"),
    adPayment: on(formData, "adPayment"),
    allPermissions: on(formData, "allPermissions"),
  };
  await connectMetaPractice(user.id, choice);
  await updateAutopilot(user.id, (s) => {
    const setup = (s.publishing.setup ??= { ...DEFAULT_SETUP, answers: {} });
    setup.answers.connect_meta = "done";
  });
  revalidatePath("/connections");
  redirect(`/connections?connected=meta`);
}

export async function practiceWhatsAppLogin(formData: FormData) {
  const user = await userOrThrow();
  if (metaMode() !== "mock") throw new Error("Practice login is off in live mode.");
  const businessId = await consumeOAuthState(String(formData.get("state") ?? ""), "whatsapp");
  if (!businessId || businessId !== user.id) redirect(`/connections?error=${encodeURIComponent("That link expired. Please tap Connect WhatsApp again.")}`);
  if (formData.get("decision") === "cancel") redirect(`/connections?error=${encodeURIComponent("You closed the WhatsApp window. Try again when ready.")}`);
  if (String(formData.get("otp") ?? "").replace(/\D/g, "").length !== 6) {
    redirect(`/connections?error=${encodeURIComponent("The OTP has 6 digits. Please tap Connect WhatsApp and try again.")}`);
  }
  try {
    await connectWhatsAppPractice(user.id, {
      phone: String(formData.get("phone") ?? ""),
      displayName: String(formData.get("displayName") || user.chosenName || user.onboarding.businessName),
      coexistence: formData.get("coexistence") !== "new",
      addedCard: on(formData, "addedCard"),
    });
  } catch (err) {
    redirect(`/connections?error=${encodeURIComponent(err instanceof Error ? err.message : "Could not connect WhatsApp.")}`);
  }
  await updateAutopilot(user.id, (s) => {
    const setup = (s.publishing.setup ??= { ...DEFAULT_SETUP, answers: {} });
    setup.answers.connect_whatsapp = "done";
    setup.answers.whatsapp_app ??= "have";
  });
  revalidatePath("/connections");
  redirect(`/connections?connected=whatsapp`);
}

/** Live Embedded Signup: a one-use state for the browser flow (practice mode uses /api/connect/whatsapp/start). */
export async function startWhatsAppConnect(): Promise<{ ok: true; state: string } | { ok: false; error: string }> {
  try {
    const user = await userOrThrow();
    return { ok: true, state: await createOAuthState(user.id, "whatsapp") };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not start." };
  }
}

export async function disconnectMeta(): Promise<ActionResult> {
  try {
    const user = await userOrThrow();
    await disconnectPlatform(user.id, "meta");
    revalidatePath("/connections");
    return { ok: true, message: "Facebook, Instagram and ads disconnected. We deleted the access keys." };
  } catch (err) {
    return fail(err, "Could not disconnect.");
  }
}

export async function disconnectWhatsApp(): Promise<ActionResult> {
  try {
    const user = await userOrThrow();
    await disconnectPlatform(user.id, "whatsapp");
    revalidatePath("/connections");
    return { ok: true, message: "WhatsApp disconnected. We deleted the access key." };
  } catch (err) {
    return fail(err, "Could not disconnect.");
  }
}

/** "Check again" (live: ask Meta; practice: re-read the practice account). */
export async function checkAgain(fix?: Partial<PracticeMetaChoice>): Promise<ActionResult> {
  try {
    const user = await userOrThrow();
    const assets = await recheck(user.id, fix);
    revalidatePath("/connections");
    if (!assets) return { ok: false, error: "Connect Facebook first." };
    return { ok: true, message: "Checked with Facebook just now." };
  } catch (err) {
    return fail(err, "Could not check.");
  }
}

// ---------------- practice customer message (shows the whole webhook path) ----------------

const PRACTICE_TEXTS = [
  "Namaste! 1 kg pack ka rate kya hai? Delivery hoti hai?",
  "Hi, do you deliver to Model Town? Need 2 packets for Sunday.",
  "Bhaiya COD available hai kya?",
  "Price please 🙏",
];

/**
 * Sends a signed, Meta-shaped webhook to our own /api/webhooks/* route, exactly like Meta would.
 * Practice mode only. The route verifies the signature, maps the Page / number to this business and
 * enqueues an `inbound` job; the worker replies (or asks first) and delivers. Watch the Live Feed.
 */
export async function sendPracticeMessage(channel: "instagram_dm" | "instagram_comment" | "facebook" | "whatsapp"): Promise<ActionResult> {
  try {
    const user = await userOrThrow();
    if (metaMode() !== "mock") throw new Error("Practice messages are only for practice mode.");
    const secret = webhookSecret()!;
    const text = PRACTICE_TEXTS[Math.floor(Math.random() * PRACTICE_TEXTS.length)];
    const id = randomUUID().replace(/-/g, "");
    const now = Math.floor(Date.now() / 1000);
    let path: string;
    let body: unknown;
    if (channel === "whatsapp") {
      const wa = await getAccount(user.id, "whatsapp");
      if (!wa) throw new Error("Connect WhatsApp first.");
      path = "/api/webhooks/whatsapp";
      body = {
        object: "whatsapp_business_account",
        entry: [{ id: wa.assets.wabaId, changes: [{ field: "messages", value: {
          messaging_product: "whatsapp",
          metadata: { phone_number_id: wa.assets.phoneNumberId, display_phone_number: wa.assets.displayPhone },
          contacts: [{ wa_id: "919876500011", profile: { name: "Practice: Meena" } }],
          messages: [{ from: "919876500011", id: `wamid.${id}`, timestamp: String(now), type: "text", text: { body: text } }],
        } }] }],
      };
    } else {
      const meta = await getAccount(user.id, "meta");
      if (!meta?.assets.page) throw new Error("Connect Facebook (with your Page) first.");
      const ig = meta.assets.instagram;
      if (channel !== "facebook" && !ig) throw new Error("Link Instagram to your Page first (step 3), then tap Check again.");
      path = "/api/webhooks/meta";
      body =
        channel === "facebook"
          ? { object: "page", entry: [{ id: meta.assets.page.id, time: now * 1000, messaging: [{ sender: { id: "practice_psid_1" }, recipient: { id: meta.assets.page.id }, timestamp: now * 1000, message: { mid: `m_${id}`, text } }] }] }
          : channel === "instagram_dm"
            ? { object: "instagram", entry: [{ id: ig!.id, time: now * 1000, messaging: [{ sender: { id: "practice_igsid_1" }, recipient: { id: ig!.id }, timestamp: now * 1000, message: { mid: `aWdf${id}`, text } }] }] }
            : { object: "instagram", entry: [{ id: ig!.id, time: now, changes: [{ field: "comments", value: { id: `1790${id.slice(0, 12)}`, text, from: { id: "practice_ig_user_2", username: "practice.priya" }, media: { id: "1790000" } } }] }] };
    }
    const raw = JSON.stringify(body);
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
    const proto = h.get("x-forwarded-proto") ?? "http";
    const res = await fetch(`${proto}://${host}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Hub-Signature-256": signBody(raw, secret) },
      body: raw,
    });
    const out = (await res.json().catch(() => ({}))) as { queued?: number; unknownAccount?: number };
    if (!res.ok || !out.queued) throw new Error(`The webhook did not queue it (${res.status}).`);
    revalidatePath("/connections");
    return { ok: true, message: `Sent “${text}”. Your agent is answering. Check the Live Feed on the Dashboard in a few seconds.` };
  } catch (err) {
    return fail(err, "Could not send the practice message.");
  }
}
