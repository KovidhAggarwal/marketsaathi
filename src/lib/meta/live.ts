import { GRAPH, callJson } from "@/connectors/http";
import type { MetaAssets, MetaSecrets, TokenKind, WhatsAppAssets } from "./accounts";
import { META_GRAPH_VERSION, type LiveMetaConfig } from "./config";

// LIVE Meta calls for connecting accounts (META_MODE=live). Type-checked; not run in tests or mock mode.
// Facts and links: docs/META-CONNECT.md §2.

export type ConnectedMeta = {
  tokenKind: TokenKind;
  secrets: MetaSecrets;
  scopes: string[];
  expiresAt: Date | null;
  assets: MetaAssets;
};

/** Facebook Login for Business dialog: config_id instead of scope, code flow (server exchanges it). */
export function loginDialogUrl(cfg: LiveMetaConfig, redirectUri: string, state: string): string {
  const q = new URLSearchParams({
    client_id: cfg.appId,
    redirect_uri: redirectUri,
    state,
    config_id: cfg.loginConfigId,
    response_type: "code",
    override_default_response_type: "true",
  });
  return `https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth?${q}`;
}

type TokenResponse = { access_token: string; token_type?: string; expires_in?: number };
type DebugToken = { data: { type?: string; scopes?: string[]; expires_at?: number; is_valid?: boolean } };

const appToken = (cfg: LiveMetaConfig) => `${cfg.appId}|${cfg.appSecret}`;

export async function exchangeCode(cfg: LiveMetaConfig, code: string, redirectUri?: string): Promise<TokenResponse> {
  const q = new URLSearchParams({ client_id: cfg.appId, client_secret: cfg.appSecret, code });
  if (redirectUri) q.set("redirect_uri", redirectUri);
  return callJson<TokenResponse>("Meta", `${GRAPH}/oauth/access_token?${q}`, { token: appToken(cfg), bearer: false });
}

export async function debugToken(cfg: LiveMetaConfig, token: string) {
  const r = await callJson<DebugToken>("Meta", `${GRAPH}/debug_token?input_token=${encodeURIComponent(token)}`, {
    token: appToken(cfg),
    bearer: false,
  });
  const exp = r.data.expires_at ?? 0;
  return {
    valid: r.data.is_valid !== false,
    systemUser: r.data.type === "SYSTEM_USER",
    scopes: r.data.scopes ?? [],
    expiresAt: exp > 0 ? new Date(exp * 1000) : null, // 0 = never expires
  };
}

/** Long-lived user token (~60 days). Only for user tokens; system-user tokens never expire. */
export async function exchangeLongLived(cfg: LiveMetaConfig, token: string): Promise<TokenResponse> {
  const q = new URLSearchParams({
    grant_type: "fb_exchange_token",
    client_id: cfg.appId,
    client_secret: cfg.appSecret,
    fb_exchange_token: token,
  });
  return callJson<TokenResponse>("Meta", `${GRAPH}/oauth/access_token?${q}`, { token: appToken(cfg), bearer: false });
}

type PageRow = {
  id: string;
  name: string;
  tasks?: string[];
  access_token?: string;
  instagram_business_account?: { id: string; username?: string };
};
type AdAccountRow = {
  id: string;
  name: string;
  account_status: number;
  currency: string;
  funding_source_details?: { id?: string; type?: number };
};

/** What the owner shared in the dialog: their Page (+ IG), ad account and portfolio. */
export async function discoverMetaAssets(token: string): Promise<{ assets: MetaAssets; pageToken?: string }> {
  const pages = await callJson<{ data: PageRow[] }>(
    "Meta",
    `${GRAPH}/me/accounts?fields=id,name,tasks,access_token,instagram_business_account{id,username}`,
    { token, bearer: false },
  );
  // Prefer the Page that has Instagram linked (that is the shop's main Page).
  const page = pages.data.find((p) => p.instagram_business_account) ?? pages.data[0];
  const ads = await callJson<{ data: AdAccountRow[] }>(
    "Meta",
    `${GRAPH}/me/adaccounts?fields=id,name,account_status,currency,funding_source_details`,
    { token, bearer: false },
  ).catch(() => ({ data: [] as AdAccountRow[] }));
  const ad = ads.data.find((a) => a.account_status === 1) ?? ads.data[0];
  const biz = await callJson<{ data: { id: string; name: string }[] }>("Meta", `${GRAPH}/me/businesses?fields=id,name`, {
    token,
    bearer: false,
  }).catch(() => ({ data: [] as { id: string; name: string }[] }));

  let webhooksSubscribed = false;
  if (page?.access_token) webhooksSubscribed = await subscribePage(page.id, page.access_token).catch(() => false);

  return {
    pageToken: page?.access_token,
    assets: {
      portfolio: biz.data[0] ?? null,
      page: page ? { id: page.id, name: page.name, tasks: page.tasks ?? [] } : null,
      instagram: page?.instagram_business_account
        ? { id: page.instagram_business_account.id, username: page.instagram_business_account.username ?? "" }
        : null,
      adAccount: ad
        ? {
            id: ad.id,
            name: ad.name,
            status: ad.account_status,
            currency: ad.currency,
            hasPayment: !!ad.funding_source_details?.id,
          }
        : null,
      webhooksSubscribed,
    },
  };
}

/** Subscribe our app to the Page's feed (comments) and messages (Messenger + IG Direct). */
export async function subscribePage(pageId: string, pageToken: string): Promise<boolean> {
  const r = await callJson<{ success?: boolean }>(
    "Meta",
    `${GRAPH}/${pageId}/subscribed_apps?subscribed_fields=feed,messages`,
    { token: pageToken, bearer: false, method: "POST" },
  );
  return !!r.success;
}

/** Full live connect after the Login for Business redirect. */
export async function connectMetaLive(cfg: LiveMetaConfig, code: string, redirectUri: string): Promise<ConnectedMeta> {
  const t = await exchangeCode(cfg, code, redirectUri);
  let token = t.access_token;
  let info = await debugToken(cfg, token);
  if (!info.systemUser && info.expiresAt && info.expiresAt.getTime() - Date.now() < 7 * 86_400_000) {
    token = (await exchangeLongLived(cfg, token)).access_token;
    info = await debugToken(cfg, token);
  }
  const { assets, pageToken } = await discoverMetaAssets(token);
  return {
    tokenKind: info.systemUser ? "system_user" : "user",
    secrets: { accessToken: token, pageToken },
    scopes: info.scopes,
    expiresAt: info.expiresAt,
    assets,
  };
}

// ---------------- WhatsApp Embedded Signup ----------------

export type ConnectedWhatsApp = { token: string; scopes: string[]; expiresAt: Date | null; assets: WhatsAppAssets };

/**
 * After the Embedded Signup popup: exchange the code for a business token, read the number, subscribe our
 * app to the WABA's webhooks and register the number for Cloud API (skipped for coexistence numbers,
 * which stay registered to the WhatsApp Business app).
 */
export async function connectWhatsAppLive(
  cfg: LiveMetaConfig,
  input: { code: string; wabaId: string; phoneNumberId: string; coexistence: boolean },
): Promise<ConnectedWhatsApp> {
  const t = await exchangeCode(cfg, input.code);
  const token = t.access_token;
  const info = await debugToken(cfg, token);
  const phone = await callJson<{
    display_phone_number: string;
    verified_name: string;
    code_verification_status?: string;
    quality_rating?: string;
  }>(
    "WhatsApp",
    `${GRAPH}/${input.phoneNumberId}?fields=display_phone_number,verified_name,code_verification_status,quality_rating`,
    { token },
  );
  const sub = await callJson<{ success?: boolean }>("WhatsApp", `${GRAPH}/${input.wabaId}/subscribed_apps`, {
    token,
    method: "POST",
  }).catch(() => ({ success: false }));
  if (!input.coexistence) {
    const pin = String(Math.floor(100000 + Math.random() * 900000)); // two-step PIN; owner can reset in WhatsApp Manager
    await callJson("WhatsApp", `${GRAPH}/${input.phoneNumberId}/register`, {
      token,
      body: { messaging_product: "whatsapp", pin },
    });
  }
  return {
    token,
    scopes: info.scopes,
    expiresAt: info.expiresAt,
    assets: {
      wabaId: input.wabaId,
      phoneNumberId: input.phoneNumberId,
      displayPhone: phone.display_phone_number,
      verifiedName: phone.verified_name,
      codeVerified: phone.code_verification_status !== "NOT_VERIFIED",
      hasPayment: false, // not readable with a business token; the owner confirms it in the coach
      coexistence: input.coexistence,
      qualityRating: phone.quality_rating,
      webhooksSubscribed: !!sub.success,
    },
  };
}

/** Re-read assets for "Check again" (live). */
export async function recheckMeta(secrets: MetaSecrets): Promise<MetaAssets> {
  return (await discoverMetaAssets(secrets.accessToken)).assets;
}
