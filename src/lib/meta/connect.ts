import { seeded } from "@/connectors/simulated";
import { getUser } from "@/lib/db";
import { updateAutopilot } from "@/lib/store/autopilot";
import { agentNow, logActivity } from "@/lib/store/core";
import type { AutopilotState } from "@/lib/types/autopilot";
import type { ConnectionKey } from "@/lib/types/publishing";
import {
  getAccount,
  getSecrets,
  removeAccount,
  saveAccount,
  updateAssets,
  type MetaAssets,
  type Platform,
  type WhatsAppAssets,
} from "./accounts";
import { META_SCOPES, WHATSAPP_SCOPES, liveConfig, metaMode } from "./config";
import { connectMetaLive, connectWhatsAppLive, recheckMeta } from "./live";

// Connect / disconnect / check again, for both modes. Mock (default) uses the practice login: fake ids and
// tokens that are still sealed and stored exactly like real ones, so everything downstream is exercised.

export type PracticeMetaChoice = {
  pageName: string;
  /** Owner shared their Page in the dialog. */
  sharePage: boolean;
  /** Instagram professional account is linked to the Page. */
  instagramLinked: boolean;
  instagramUsername?: string;
  shareAdAccount: boolean;
  adPayment: boolean;
  /** Owner left every permission ticked. */
  allPermissions: boolean;
};

export type PracticeWhatsAppChoice = { phone: string; displayName: string; coexistence: boolean; addedCard: boolean };

const META_KEYS: ConnectionKey[] = ["facebook", "instagram", "metaAds"];

function fakeId(seed: string, salt: string, digits = 15) {
  return String(Math.floor(seeded(seed, salt) * 10 ** digits)).padStart(digits, "1");
}

export function practiceMetaAssets(businessId: string, c: PracticeMetaChoice): MetaAssets {
  const slug = c.pageName.toLowerCase().replace(/[^a-z0-9]+/g, "") || "myshop";
  return {
    portfolio: { id: fakeId(businessId, "biz"), name: c.pageName },
    page: c.sharePage ? { id: fakeId(businessId, "page"), name: c.pageName, tasks: ["CREATE_CONTENT", "MESSAGING", "MODERATE", "ADVERTISE", "ANALYZE"] } : null,
    instagram: c.sharePage && c.instagramLinked ? { id: fakeId(businessId, "ig", 17), username: c.instagramUsername?.replace(/^@/, "") || slug } : null,
    adAccount: c.shareAdAccount
      ? { id: `act_${fakeId(businessId, "act")}`, name: `${c.pageName} ads`, status: 1, hasPayment: c.adPayment, currency: "INR" }
      : null,
    webhooksSubscribed: c.sharePage,
  };
}

/** Mirror the vault into the publishing slice's connection cards (what the rest of the app reads). */
function syncConnections(s: AutopilotState, platform: Platform, assets: MetaAssets | WhatsAppAssets | null, simulated: boolean) {
  const now = agentNow(s).toISOString();
  const set = (key: ConnectionKey, handle: string | null) => {
    const list = s.publishing.connections;
    const existing = list.find((c) => c.key === key);
    const next = handle
      ? { key, status: "connected" as const, handle, connectedAt: existing?.status === "connected" ? existing.connectedAt : now, simulated }
      : { key, status: "disconnected" as const, handle: existing?.handle, connectedAt: existing?.connectedAt, simulated };
    if (existing) Object.assign(existing, next);
    else if (handle) list.push(next);
  };
  if (platform === "whatsapp") {
    const a = assets as WhatsAppAssets | null;
    set("whatsapp", a ? a.displayPhone : null);
    return;
  }
  const a = assets as MetaAssets | null;
  set("facebook", a?.page ? a.page.name : null);
  set("instagram", a?.instagram ? `@${a.instagram.username}` : null);
  set("metaAds", a?.adAccount ? a.adAccount.name : null);
}

function connectedSummary(a: MetaAssets) {
  return [a.page && `Page “${a.page.name}”`, a.instagram && `Instagram @${a.instagram.username}`, a.adAccount && "ad account"]
    .filter(Boolean)
    .join(", ");
}

async function afterMetaSaved(businessId: string, assets: MetaAssets, simulated: boolean) {
  await updateAutopilot(businessId, (s) => {
    syncConnections(s, "meta", assets, simulated);
    logActivity(s, {
      kind: "system",
      status: "done",
      title: `Connected Facebook${simulated ? " (practice)" : ""}: ${connectedSummary(assets) || "no Page shared yet"}`,
      detail: simulated
        ? "Practice login: nothing is really posted or spent. Your agent behaves exactly as it will after the real connection."
        : "Your agent can now post, reply and boost within your rules in Agent Settings.",
      href: "/connections",
    });
  });
}

/** Practice login (META_MODE=mock). */
export async function connectMetaPractice(businessId: string, c: PracticeMetaChoice) {
  const assets = practiceMetaAssets(businessId, c);
  const scopes = c.allPermissions ? [...META_SCOPES] : META_SCOPES.filter((s) => !s.startsWith("ads_") && s !== "pages_messaging");
  await saveAccount(businessId, "meta", {
    tokenKind: "system_user",
    secrets: { accessToken: `practice_${fakeId(businessId, "tok", 24)}`, pageToken: `practice_page_${fakeId(businessId, "ptok", 24)}` },
    scopes,
    assets,
    simulated: true,
    expiresAt: null,
  });
  await afterMetaSaved(businessId, assets, true);
  return assets;
}

/** Real Login for Business redirect (META_MODE=live). */
export async function connectMetaFromCode(businessId: string, code: string, redirectUri: string) {
  const cfg = liveConfig();
  if (!cfg.ok) throw new Error(`Meta app not configured: ${cfg.missing.join(", ")}`);
  const r = await connectMetaLive(cfg.cfg, code, redirectUri);
  await saveAccount(businessId, "meta", { ...r, simulated: false });
  await afterMetaSaved(businessId, r.assets, false);
  return r.assets;
}

async function afterWhatsAppSaved(businessId: string, a: WhatsAppAssets, simulated: boolean) {
  await updateAutopilot(businessId, (s) => {
    syncConnections(s, "whatsapp", a, simulated);
    logActivity(s, {
      kind: "system",
      status: "done",
      title: `Connected WhatsApp${simulated ? " (practice)" : ""}: ${a.displayPhone}`,
      detail: a.coexistence
        ? "You keep using the WhatsApp Business app on your phone. Your agent answers from the same number."
        : "Your agent can now reply to customers on WhatsApp within your rules in Agent Settings.",
      href: "/connections",
    });
  });
}

export function normaliseIndianPhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  const ten = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 11 && digits.startsWith("0") ? digits.slice(1) : digits;
  return /^[6-9]\d{9}$/.test(ten) ? `+91 ${ten.slice(0, 5)} ${ten.slice(5)}` : null;
}

export async function connectWhatsAppPractice(businessId: string, c: PracticeWhatsAppChoice) {
  const phone = normaliseIndianPhone(c.phone);
  if (!phone) throw new Error("Please type a 10-digit Indian mobile number.");
  const assets: WhatsAppAssets = {
    wabaId: fakeId(businessId, "waba"),
    phoneNumberId: fakeId(businessId + phone, "phone"),
    displayPhone: phone,
    verifiedName: c.displayName,
    codeVerified: true,
    hasPayment: c.addedCard,
    coexistence: c.coexistence,
    qualityRating: "GREEN",
    webhooksSubscribed: true,
  };
  await saveAccount(businessId, "whatsapp", {
    tokenKind: "business",
    secrets: { accessToken: `practice_wa_${fakeId(businessId, "watok", 24)}` },
    scopes: [...WHATSAPP_SCOPES],
    assets,
    simulated: true,
    expiresAt: null,
  });
  await afterWhatsAppSaved(businessId, assets, true);
  return assets;
}

export async function connectWhatsAppFromSignup(
  businessId: string,
  input: { code: string; wabaId: string; phoneNumberId: string; coexistence: boolean },
) {
  const cfg = liveConfig();
  if (!cfg.ok) throw new Error(`Meta app not configured: ${cfg.missing.join(", ")}`);
  const r = await connectWhatsAppLive(cfg.cfg, input);
  await saveAccount(businessId, "whatsapp", {
    tokenKind: "business",
    secrets: { accessToken: r.token },
    scopes: r.scopes,
    assets: r.assets,
    simulated: false,
    expiresAt: r.expiresAt,
  });
  await afterWhatsAppSaved(businessId, r.assets, false);
  return r.assets;
}

/** Disconnect: delete tokens + routing, grey out the cards, tell the Live Feed. */
export async function disconnectPlatform(businessId: string, platform: Platform) {
  const acc = await getAccount(businessId, platform);
  await removeAccount(businessId, platform);
  await updateAutopilot(businessId, (s) => {
    syncConnections(s, platform, null, acc?.simulated ?? true);
    // Practice cards made before this feature (connectSimulated) are greyed out too.
    if (platform === "meta") for (const k of META_KEYS) { const c = s.publishing.connections.find((x) => x.key === k); if (c) c.status = "disconnected"; }
    logActivity(s, {
      kind: "system",
      status: "done",
      title: `Disconnected ${platform === "meta" ? "Facebook, Instagram and ads" : "WhatsApp"}`,
      detail: "Your agent stopped using these accounts and we deleted the access keys Meta gave us.",
      href: "/connections",
    });
  });
}

/** "Check again": re-read what Meta says (live), or apply the owner's fixes (practice). */
export async function recheck(businessId: string, practiceFix?: Partial<PracticeMetaChoice>) {
  const acc = await getAccount(businessId, "meta");
  if (!acc) return null;
  let assets = acc.assets;
  if (acc.simulated) {
    if (practiceFix) {
      const user = await getUser(businessId);
      const name = assets.page?.name ?? user?.chosenName ?? user?.onboarding.businessName ?? "My shop";
      assets = practiceMetaAssets(businessId, {
        pageName: name,
        sharePage: practiceFix.sharePage ?? !!assets.page,
        instagramLinked: practiceFix.instagramLinked ?? !!assets.instagram,
        instagramUsername: assets.instagram?.username,
        shareAdAccount: practiceFix.shareAdAccount ?? !!assets.adAccount,
        adPayment: practiceFix.adPayment ?? !!assets.adAccount?.hasPayment,
        allPermissions: true,
      });
      await updateAssets(businessId, "meta", assets);
    }
  } else if (metaMode() === "live") {
    const secrets = await getSecrets(businessId, "meta");
    if (!secrets) return acc.assets;
    assets = await recheckMeta(secrets);
    await updateAssets(businessId, "meta", assets);
  }
  await updateAutopilot(businessId, (s) => syncConnections(s, "meta", assets, acc.simulated));
  return assets;
}
