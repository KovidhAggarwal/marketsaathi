import { beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { rows } from "@/lib/db";
import { getJob } from "@/lib/jobs/queue";
import { HANDLERS } from "@/agent/jobs";
import { clockTick } from "@/agent/clock";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { getConnector, RealConnector, SimulatedConnector } from "@/connectors";
import { igContainerBody } from "@/connectors/meta-graph";
import { messageBody } from "@/connectors/meta-messaging";
import { POST as metaPost, GET as metaGet } from "@/app/api/webhooks/meta/route";
import { POST as waPost } from "@/app/api/webhooks/whatsapp/route";
import { seal, unseal } from "./vault";
import {
  businessFor,
  consumeOAuthState,
  createOAuthState,
  getAccount,
  getSecrets,
  saveAccount,
  type InboundRef,
} from "./accounts";
import { connectMetaPractice, connectWhatsAppPractice, disconnectPlatform, normaliseIndianPhone, recheck, type PracticeMetaChoice } from "./connect";
import { allGreen, metaChecks, whatsappChecks } from "./checks";
import { coachView, nextStep } from "./coach";
import { META_SCOPES, webhookSecret } from "./config";
import { decide, deliverPending, WINDOW_MS } from "./deliver";
import { handshake, parseMetaWebhook, parseWhatsAppWebhook, signBody, verifySignature } from "./webhooks";
import { refreshDueTokens } from "./refresh";
import { loginDialogUrl } from "./live";
import { firstPrice, marketplaceListing } from "./marketplace";

const FULL: PracticeMetaChoice = {
  pageName: "Simran's Masale",
  sharePage: true,
  instagramLinked: true,
  shareAdAccount: true,
  adPayment: true,
  allPermissions: true,
};

function signedRequest(path: string, body: unknown, secret = webhookSecret()!) {
  const raw = JSON.stringify(body);
  return new NextRequest(`http://localhost${path}`, {
    method: "POST",
    body: raw,
    headers: { "content-type": "application/json", "x-hub-signature-256": signBody(raw, secret) },
  });
}

const igDm = (igId: string, mid: string, text = "Price please?") => ({
  object: "instagram",
  entry: [{ id: igId, time: Date.now(), messaging: [{ sender: { id: "igsid_9" }, recipient: { id: igId }, timestamp: Date.now(), message: { mid, text } }] }],
});

describe("token vault", () => {
  it("seals with AES-256-GCM: round-trips, hides the plaintext and rejects tampering", () => {
    const s = seal("EAAG-secret-token");
    expect(s.startsWith("v1:")).toBe(true);
    expect(s).not.toContain("EAAG");
    expect(unseal(s)).toBe("EAAG-secret-token");
    expect(seal("x")).not.toBe(seal("x")); // random IV
    const parts = s.split(":");
    parts[3] = Buffer.from("tampered").toString("base64");
    expect(() => unseal(parts.join(":"))).toThrow();
  });
});

describe("meta accounts (Postgres)", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("stores tokens sealed, maps page/IG ids to the business, and forgets everything on disconnect", async () => {
    const u = await createDemoUser();
    await saveAccount(u.id, "meta", {
      tokenKind: "system_user",
      secrets: { accessToken: "EAAB-live-looking", pageToken: "EAAP-page" },
      scopes: [...META_SCOPES],
      assets: { page: { id: "111", name: "Shop", tasks: [] }, instagram: { id: "222", username: "shop" } },
      simulated: false,
    });
    const [raw] = await rows<{ secret_enc: string }>(sql`SELECT secret_enc FROM platform_tokens WHERE business_id = ${u.id}`);
    expect(raw.secret_enc).not.toContain("EAAB");
    expect((await getSecrets(u.id, "meta"))?.pageToken).toBe("EAAP-page");
    expect(await businessFor("fb_page", "111")).toBe(u.id);
    expect(await businessFor("ig_user", "222")).toBe(u.id);

    await disconnectPlatform(u.id, "meta");
    expect(await getAccount(u.id, "meta")).toBeNull();
    expect(await businessFor("fb_page", "111")).toBeNull();
  });

  it("OAuth states are one-use, kind-bound and expire", async () => {
    const u = await createDemoUser();
    const s = await createOAuthState(u.id, "meta");
    expect(await consumeOAuthState(s, "meta")).toBe(u.id);
    expect(await consumeOAuthState(s, "meta")).toBeNull(); // used
    const w = await createOAuthState(u.id, "whatsapp");
    expect(await consumeOAuthState(w, "meta")).toBeNull(); // wrong kind
    const old = await createOAuthState(u.id, "meta", -1);
    expect(await consumeOAuthState(old, "meta")).toBeNull(); // expired
  });
});

describe("practice connect + setup coach", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("a fresh owner: coach starts at step 1, practice login turns the steps green and logs it", async () => {
    const u = await createDemoUser();
    let view = coachView(undefined, []);
    expect(nextStep(view)?.step.id).toBe("fb_account");

    await connectMetaPractice(u.id, FULL);
    await connectWhatsAppPractice(u.id, { phone: "98765 43210", displayName: "Simran's Masale", coexistence: true, addedCard: false });
    const meta = await getAccount(u.id, "meta");
    const wa = await getAccount(u.id, "whatsapp");
    expect(meta?.simulated).toBe(true);
    expect(wa?.assets.displayPhone).toBe("+91 98765 43210");

    const checks = [...metaChecks(meta, { wantsAds: true }), ...whatsappChecks(wa)];
    expect(allGreen(metaChecks(meta, { wantsAds: true }))).toBe(true);
    view = coachView({ lang: "en", answers: {}, wantsAds: true }, checks);
    for (const id of ["fb_account", "page", "instagram", "whatsapp_app", "ads_payment", "connect_meta", "connect_whatsapp"]) {
      expect(view.find((v) => v.step.id === id)?.status, id).toBe("verified");
    }
    expect(nextStep(view)).toBeNull();

    const s = await getAutopilot(u.id);
    const conn = Object.fromEntries(s.publishing.connections.map((c) => [c.key, c]));
    expect(conn.facebook.status).toBe("connected");
    expect(conn.instagram.handle).toBe("@simransmasale");
    expect(conn.whatsapp.handle).toBe("+91 98765 43210");
    expect(s.core.activity.some((a) => a.title.startsWith("Connected Facebook (practice)"))).toBe(true);
    // Practice accounts never reach real platforms.
    expect(getConnector(s, "instagram", u.id)).toBeInstanceOf(SimulatedConnector);
  });

  it("catches a missing Instagram link and an unticked permission, then goes green after the fix", async () => {
    const u = await createDemoUser();
    await connectMetaPractice(u.id, { ...FULL, instagramLinked: false, allPermissions: false });
    let checks = metaChecks(await getAccount(u.id, "meta"));
    expect(checks.find((c) => c.id === "instagram")?.ok).toBe(false);
    expect(checks.find((c) => c.id === "permissions")?.fix).toContain("ads_management");
    const view = coachView({ lang: "en", answers: { instagram: "done" } }, checks);
    expect(view.find((v) => v.step.id === "instagram")?.status).toBe("needs_fix"); // Meta beats "I did it"

    await recheck(u.id, { instagramLinked: true });
    checks = metaChecks(await getAccount(u.id, "meta"));
    expect(checks.find((c) => c.id === "instagram")?.ok).toBe(true);
    expect(await businessFor("ig_user", (await getAccount(u.id, "meta"))!.assets.instagram!.id)).toBe(u.id);
  });

  it("real connections use the per-business RealConnector", async () => {
    const u = await createDemoUser();
    await updateAutopilot(u.id, (s) => {
      s.publishing.connections.push({ key: "instagram", status: "connected", simulated: false, handle: "@x" });
    });
    expect(getConnector(await getAutopilot(u.id), "instagram", u.id)).toBeInstanceOf(RealConnector);
  });

  it("validates Indian mobile numbers", () => {
    expect(normaliseIndianPhone("+91 98765-43210")).toBe("+91 98765 43210");
    expect(normaliseIndianPhone("09876543210")).toBe("+91 98765 43210");
    expect(normaliseIndianPhone("12345")).toBeNull();
  });
});

describe("webhook parsing + signatures", () => {
  it("verifies X-Hub-Signature-256 over the raw body", () => {
    const raw = '{"a":1}';
    expect(verifySignature(raw, signBody(raw, "s3cret"), "s3cret")).toBe(true);
    expect(verifySignature(raw, signBody(raw, "other"), "s3cret")).toBe(false);
    expect(verifySignature('{"a":2}', signBody(raw, "s3cret"), "s3cret")).toBe(false);
    expect(verifySignature(raw, null, "s3cret")).toBe(false);
  });

  it("answers the subscription handshake only with the right verify token", () => {
    const ok = new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": "vt", "hub.challenge": "42" });
    expect(handshake(ok, "vt")).toBe("42");
    expect(handshake(ok, "nope")).toBeNull();
  });

  it("parses Messenger, IG Direct, IG and FB comments; skips echoes and our own comments", () => {
    const ev = parseMetaWebhook({
      object: "page",
      entry: [
        {
          id: "PAGE",
          time: 1765000000000,
          messaging: [
            { sender: { id: "PSID" }, recipient: { id: "PAGE" }, timestamp: 1765000000000, message: { mid: "m1", text: "hi" } },
            { sender: { id: "PAGE" }, recipient: { id: "PSID" }, timestamp: 1765000000000, message: { mid: "m2", text: "echo", is_echo: true } },
          ],
          changes: [
            { field: "feed", value: { item: "comment", verb: "add", comment_id: "c1", message: "rate?", from: { id: "U1", name: "Asha" } } },
            { field: "feed", value: { item: "comment", verb: "add", comment_id: "c2", message: "thanks", from: { id: "PAGE", name: "Shop" } } },
          ],
        },
      ],
    });
    expect(ev.map((e) => [e.message.channel, e.message.externalId])).toEqual([
      ["facebook", "m1"],
      ["facebook", "c1"],
    ]);
    expect(ev[1].ref.commentId).toBe("c1");
    expect(ev[0].message.at).toBe(new Date(1765000000000).toISOString());

    const ig = parseMetaWebhook({
      object: "instagram",
      entry: [{ id: "IG", time: 1765000000, changes: [{ field: "comments", value: { id: "ic1", text: "Price?", from: { id: "U2", username: "priya" } } }] }],
    });
    expect(ig[0]).toMatchObject({ link: { kind: "ig_user", id: "IG" }, message: { channel: "instagram_comment", handle: "@priya" } });
  });

  it("parses WhatsApp text and button messages and ignores status updates", () => {
    const ev = parseWhatsAppWebhook({
      object: "whatsapp_business_account",
      entry: [
        {
          id: "WABA",
          changes: [
            {
              field: "messages",
              value: {
                metadata: { phone_number_id: "PN1" },
                contacts: [{ wa_id: "919800000001", profile: { name: "Meena" } }],
                messages: [
                  { from: "919800000001", id: "wamid.1", timestamp: "1765000000", type: "text", text: { body: "COD?" } },
                  { from: "919800000001", id: "wamid.2", timestamp: "1765000001", type: "button", button: { text: "Yes, order" } },
                ],
                statuses: [{ id: "wamid.0", status: "delivered" }],
              },
            },
          ],
        },
      ],
    });
    expect(ev).toHaveLength(2);
    expect(ev[0].message).toMatchObject({ channel: "whatsapp", name: "Meena", phone: "+919800000001", text: "COD?" });
    expect(ev[1].message.text).toBe("Yes, order");
    expect(ev[0].link).toEqual({ kind: "wa_phone", id: "PN1" });
  });
});

describe("webhook routes → inbound jobs → reply → delivery", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("GET handshake works in practice mode", async () => {
    const res = metaGet(new NextRequest("http://localhost/api/webhooks/meta?hub.mode=subscribe&hub.verify_token=marketsaathi-practice-verify&hub.challenge=777"));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("777");
  });

  it("rejects bad signatures, ignores unknown accounts, de-duplicates retries", async () => {
    const u = await createDemoUser();
    const ig = (await connectMetaPractice(u.id, FULL)).instagram!;
    expect((await metaPost(signedRequest("/api/webhooks/meta", igDm(ig.id, "mid.A"), "wrong-secret"))).status).toBe(401);
    const unknown = await (await metaPost(signedRequest("/api/webhooks/meta", igDm("999", "mid.B")))).json();
    expect(unknown).toMatchObject({ ok: true, queued: 0, unknownAccount: 1 });
    const first = await (await metaPost(signedRequest("/api/webhooks/meta", igDm(ig.id, "mid.A")))).json();
    const retry = await (await metaPost(signedRequest("/api/webhooks/meta", igDm(ig.id, "mid.A")))).json();
    expect(first.queued).toBe(1);
    expect(retry).toMatchObject({ queued: 0, duplicates: 1 });
  });

  it("full practice path: IG DM webhook → inbound job → agent reply → delivered (simulated) + Live Feed", async () => {
    const u = await createDemoUser();
    await updateAutopilot(u.id, (s) => {
      s.core.settings.mode = "full_auto"; // owner allowed replies without asking
    });
    const ig = (await connectMetaPractice(u.id, FULL)).instagram!;
    const out = await (await metaPost(signedRequest("/api/webhooks/meta", igDm(ig.id, "mid.FULL", "Namaste, 1 kg ka rate?")))).json();
    const [job] = await rows<{ id: number }>(sql`SELECT id FROM jobs WHERE type = 'inbound' AND business_id = ${u.id}`);
    expect(out.queued).toBe(1);
    const res = await HANDLERS.inbound((await getJob(Number(job.id)))!);
    expect((res.result as { delivery: { sent: number } }).delivery.sent).toBeGreaterThanOrEqual(1);

    const s = await getAutopilot(u.id);
    const contact = s.crm.contacts.find((c) => c.messages.some((m) => m.externalId === "mid.FULL"))!;
    const reply = contact.messages.find((m) => m.from === "agent" && m.channel === "instagram_dm")!;
    expect(reply.deliveryId).toMatch(/^sim_free_text_/);
    expect(reply.deliveredAt).toBeTruthy();
    expect(s.core.activity.some((a) => a.title.startsWith("Delivered") && a.title.includes("(practice)"))).toBe(true);
  });

  it("asks first when Agent Settings say so: nothing is delivered until the owner approves", async () => {
    const u = await createDemoUser(); // default mode approve_all
    const wa = await connectWhatsAppPractice(u.id, { phone: "9876543210", displayName: "Shop", coexistence: true, addedCard: false });
    const body = {
      object: "whatsapp_business_account",
      entry: [{ id: wa.wabaId, changes: [{ field: "messages", value: { metadata: { phone_number_id: wa.phoneNumberId }, contacts: [{ wa_id: "919800000002", profile: { name: "Ravi" } }], messages: [{ from: "919800000002", id: "wamid.ASK", timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: "Delivery to Sarabha Nagar?" } }] } }] }],
    };
    expect((await (await waPost(signedRequest("/api/webhooks/whatsapp", body))).json()).queued).toBe(1);
    const [job] = await rows<{ id: number }>(sql`SELECT id FROM jobs WHERE type = 'inbound' AND business_id = ${u.id}`);
    const res = await HANDLERS.inbound((await getJob(Number(job.id)))!);
    expect((res.result as { delivery: { sent: number } }).delivery.sent).toBe(0);
    const s = await getAutopilot(u.id);
    const ravi = s.crm.contacts.find((c) => c.phone === "+919800000002")!;
    expect(ravi.messages.some((m) => m.from === "agent" && m.status === "awaiting_approval")).toBe(true);
  });
});

describe("delivery rules (24-hour windows, templates, comments)", () => {
  const ref = (channel: InboundRef["channel"], hoursAgo: number, commentId?: string): InboundRef => ({
    businessId: "b",
    externalId: "x",
    channel,
    accountId: "acc",
    senderId: "them",
    commentId,
    receivedAt: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(),
  });
  const msg = (kind: "reply" | "broadcast", channel: "whatsapp" | "instagram_dm" | "instagram_comment") =>
    ({ id: "m", at: new Date().toISOString(), from: "agent", channel, text: "hi", kind, status: "sent" }) as const;

  it("WhatsApp: free text inside 24 h, approved template outside it or for offers", () => {
    expect(decide(msg("reply", "whatsapp"), ref("whatsapp", 2), new Date())).toMatchObject({ send: true, via: "free_text" });
    expect(decide(msg("reply", "whatsapp"), ref("whatsapp", 30), new Date())).toMatchObject({ send: true, via: "template" });
    expect(decide(msg("broadcast", "whatsapp"), ref("whatsapp", 1), new Date())).toMatchObject({ send: true, via: "template" });
  });

  it("Instagram/Messenger: no DM after 24 h, offers never by DM, comments get a public reply", () => {
    expect(decide(msg("reply", "instagram_dm"), ref("instagram_dm", 1), new Date())).toMatchObject({ send: true, via: "free_text" });
    expect(decide(msg("reply", "instagram_dm"), ref("instagram_dm", WINDOW_MS / 3_600_000 + 1), new Date()).send).toBe(false);
    expect(decide(msg("broadcast", "instagram_dm"), ref("instagram_dm", 1), new Date()).send).toBe(false);
    expect(decide(msg("reply", "instagram_comment"), ref("instagram_comment", 40, "c9"), new Date())).toMatchObject({
      via: "comment_reply",
      target: { kind: "comment", commentId: "c9" },
    });
  });

  it("does nothing for businesses without connected accounts", async () => {
    useTempDb();
    const u = await createDemoUser();
    expect(await deliverPending(u.id)).toMatchObject({ sent: 0, failed: 0 });
  });
});

describe("token refresh job", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("renews expiring tokens, marks dead ones red with a Live Feed note, and the clock schedules it daily", async () => {
    const a = await createDemoUser();
    const b = await createDemoUser();
    const base = { tokenKind: "user" as const, secrets: { accessToken: "practice" }, scopes: [], assets: {}, simulated: true };
    await saveAccount(a.id, "meta", { ...base, expiresAt: new Date(Date.now() + 3 * 86_400_000) });
    await saveAccount(b.id, "meta", { ...base, expiresAt: new Date(Date.now() - 1000) });
    await updateAutopilot(b.id, (s) => {
      s.publishing.connections.push({ key: "facebook", status: "connected", simulated: true, handle: "Shop" });
    });

    const counts = await refreshDueTokens();
    expect(counts).toMatchObject({ refreshed: 1, expired: 1 });
    const renewed = await getAccount(a.id, "meta");
    expect(new Date(renewed!.expiresAt!).getTime()).toBeGreaterThan(Date.now() + 50 * 86_400_000);
    expect((await getAccount(b.id, "meta"))?.status).toBe("expired");
    const sb = await getAutopilot(b.id);
    expect(sb.publishing.connections.find((c) => c.key === "facebook")?.status).toBe("error");
    expect(sb.core.activity[0].title).toContain("reconnect");

    const at4am = new Date();
    at4am.setHours(4, 0, 0, 0);
    await clockTick("test-clock", at4am);
    await clockTick("test-clock", at4am);
    const jobs = await rows(sql`SELECT id FROM jobs WHERE type = 'refresh_tokens'`);
    expect(jobs).toHaveLength(1);
  });
});

describe("live request shapes (no network)", () => {
  it("builds the Login for Business URL with config_id and state, never a scope list", () => {
    const url = new URL(loginDialogUrl({ appId: "1", appSecret: "s", loginConfigId: "CFG" }, "https://x/cb", "st"));
    expect(url.searchParams.get("config_id")).toBe("CFG");
    expect(url.searchParams.get("state")).toBe("st");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("scope")).toBeNull();
  });

  it("Instagram stories and DMs", () => {
    expect(igContainerBody({ postId: "p", channel: "instagram", kind: "story", caption: "", mediaUrls: ["https://x/a.jpg"] })).toEqual({
      media_type: "STORIES",
      image_url: "https://x/a.jpg",
    });
    expect(igContainerBody({ postId: "p", channel: "instagram", kind: "story", caption: "", mediaUrls: ["https://x/a.mp4"] })).toMatchObject({
      video_url: "https://x/a.mp4",
    });
    expect(messageBody("IGSID", "hi")).toEqual({ recipient: { id: "IGSID" }, messaging_type: "RESPONSE", message: { text: "hi" } });
  });

  it("Marketplace helper writes a pasteable listing", () => {
    expect(firstPrice("₹150–₹400")).toBe("150");
    const l = marketplaceListing({
      chosenName: "Simran's Masale",
      onboarding: { businessName: "Simran's Masale", product: "Garam masala", city: "Ludhiana", priceRange: "₹150–₹400", story: "" } as never,
    });
    expect(l.text).toContain("₹150");
    expect(l.description).toContain("Ludhiana");
  });
});
