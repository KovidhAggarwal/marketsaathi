// Meta connect configuration. Default is MOCK: practice login, fake ids, nothing leaves the machine (₹0).
// META_MODE=live switches to real Facebook Login for Business + WhatsApp Embedded Signup.

export type MetaMode = "mock" | "live";

export function metaMode(): MetaMode {
  return process.env.META_MODE === "live" ? "live" : "mock";
}

export const META_GRAPH_VERSION = process.env.META_GRAPH_VERSION ?? "v27.0";

/** Permissions requested through the Login for Business configuration (docs/META-CONNECT.md §2). */
export const META_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "pages_manage_metadata",
  "pages_manage_engagement",
  "pages_messaging",
  "instagram_basic",
  "instagram_content_publish",
  "instagram_manage_comments",
  "instagram_manage_messages",
  "ads_management",
  "ads_read",
  "business_management",
] as const;

export const WHATSAPP_SCOPES = ["whatsapp_business_management", "whatsapp_business_messaging"] as const;

/** Practice-mode webhook secret. Only accepted when META_MODE is not live. */
const PRACTICE_SECRET = "marketsaathi-practice-webhook-secret";

export function webhookSecret(): string | null {
  if (process.env.META_APP_SECRET) return process.env.META_APP_SECRET;
  return metaMode() === "live" ? null : PRACTICE_SECRET;
}

export function webhookVerifyToken(): string | null {
  if (process.env.META_WEBHOOK_VERIFY_TOKEN) return process.env.META_WEBHOOK_VERIFY_TOKEN;
  return metaMode() === "live" ? null : "marketsaathi-practice-verify";
}

export function publicBaseUrl(fallback = "http://localhost:3000"): string {
  return (process.env.PUBLIC_BASE_URL ?? fallback).replace(/\/$/, "");
}

export type LiveMetaConfig = { appId: string; appSecret: string; loginConfigId: string; waConfigId?: string };

/** Live credentials, or a list of what is missing (shown on the Connections page for the team). */
export function liveConfig(): { ok: true; cfg: LiveMetaConfig } | { ok: false; missing: string[] } {
  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;
  const loginConfigId = process.env.META_LOGIN_CONFIG_ID;
  const missing = [
    !appId && "META_APP_ID",
    !appSecret && "META_APP_SECRET",
    !loginConfigId && "META_LOGIN_CONFIG_ID",
    !process.env.TOKEN_ENCRYPTION_KEY && "TOKEN_ENCRYPTION_KEY",
  ].filter(Boolean) as string[];
  if (missing.length || !appId || !appSecret || !loginConfigId) return { ok: false, missing };
  return { ok: true, cfg: { appId, appSecret, loginConfigId, waConfigId: process.env.WHATSAPP_ES_CONFIG_ID } };
}

/** The origin the browser actually used (Host / X-Forwarded-* headers), for redirects that keep the cookie. */
export function requestOrigin(req: { headers: Headers; nextUrl: { protocol: string; host: string } }): string {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(/:$/, "");
  return `${proto}://${host}`;
}
