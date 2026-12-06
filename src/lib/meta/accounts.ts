import { and, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { db, withTx } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import { sealJson, unsealJson } from "./vault";

// Connected Meta / WhatsApp accounts of a business. Tokens live sealed in platform_tokens.secret_enc and
// are only unsealed inside server code that is about to call Meta. Non-secret ids live in `assets` and in
// platform_links (so a webhook for page 123 finds its business).

export type Platform = "meta" | "whatsapp";
export type TokenKind = "system_user" | "user" | "business";
export type AccountStatus = "active" | "expired" | "revoked" | "error";
export type LinkKind = "fb_page" | "ig_user" | "waba" | "wa_phone" | "ad_account";

export type MetaAssets = {
  portfolio?: { id: string; name: string } | null;
  page?: { id: string; name: string; tasks: string[] } | null;
  /** Instagram professional account linked to the Page. */
  instagram?: { id: string; username: string } | null;
  adAccount?: { id: string; name: string; status: number; hasPayment: boolean; currency: string } | null;
  webhooksSubscribed?: boolean;
};

export type WhatsAppAssets = {
  wabaId: string;
  phoneNumberId: string;
  displayPhone: string;
  verifiedName: string;
  codeVerified: boolean;
  hasPayment: boolean;
  coexistence: boolean;
  qualityRating?: string;
  webhooksSubscribed?: boolean;
};

export type MetaSecrets = { accessToken: string; pageToken?: string };
export type WhatsAppSecrets = { accessToken: string };

export type AssetsFor<P extends Platform> = P extends "meta" ? MetaAssets : WhatsAppAssets;
export type SecretsFor<P extends Platform> = P extends "meta" ? MetaSecrets : WhatsAppSecrets;

export type Account<P extends Platform = Platform> = {
  businessId: string;
  platform: P;
  tokenKind: TokenKind;
  scopes: string[];
  assets: AssetsFor<P>;
  simulated: boolean;
  status: AccountStatus;
  expiresAt: string | null;
  refreshedAt: string | null;
  lastError: string | null;
  connectedAt: string;
};

export type SaveAccount<P extends Platform> = {
  tokenKind: TokenKind;
  secrets: SecretsFor<P>;
  scopes: string[];
  assets: AssetsFor<P>;
  simulated: boolean;
  expiresAt?: Date | null;
};

/** External ids a webhook can arrive for, per platform. */
export function linksFor(platform: Platform, assets: MetaAssets | WhatsAppAssets): { kind: LinkKind; id: string }[] {
  if (platform === "whatsapp") {
    const a = assets as WhatsAppAssets;
    return [
      { kind: "waba", id: a.wabaId },
      { kind: "wa_phone", id: a.phoneNumberId },
    ];
  }
  const a = assets as MetaAssets;
  return [
    a.page && { kind: "fb_page" as const, id: a.page.id },
    a.instagram && { kind: "ig_user" as const, id: a.instagram.id },
    a.adAccount && { kind: "ad_account" as const, id: a.adAccount.id },
  ].filter(Boolean) as { kind: LinkKind; id: string }[];
}

const KINDS: Record<Platform, LinkKind[]> = { meta: ["fb_page", "ig_user", "ad_account"], whatsapp: ["waba", "wa_phone"] };

async function replaceLinks(businessId: string, platform: Platform, assets: MetaAssets | WhatsAppAssets, now: string) {
  const tx = await db();
  await tx
    .delete(t.platformLinks)
    .where(and(eq(t.platformLinks.businessId, businessId), inArray(t.platformLinks.kind, KINDS[platform])));
  const links = linksFor(platform, assets);
  if (!links.length) return;
  // A Page can only drive one business: a reconnect from another business takes the link over.
  await tx
    .insert(t.platformLinks)
    .values(links.map((l) => ({ kind: l.kind, externalId: l.id, businessId })))
    .onConflictDoUpdate({
      target: [t.platformLinks.kind, t.platformLinks.externalId],
      set: { businessId, createdAt: now },
    });
}

export async function saveAccount<P extends Platform>(businessId: string, platform: P, a: SaveAccount<P>) {
  const now = new Date().toISOString();
  const values = {
    businessId,
    platform,
    tokenKind: a.tokenKind,
    secretEnc: sealJson(a.secrets),
    scopes: a.scopes.join(","),
    assets: a.assets,
    simulated: a.simulated,
    status: "active",
    expiresAt: a.expiresAt ? a.expiresAt.toISOString() : null,
    refreshedAt: now,
    lastError: null,
    updatedAt: now,
  };
  await withTx(async (tx) => {
    await tx
      .insert(t.platformTokens)
      .values({ ...values, createdAt: now })
      .onConflictDoUpdate({ target: [t.platformTokens.businessId, t.platformTokens.platform], set: values });
    await replaceLinks(businessId, platform, a.assets, now);
  });
}

type Row = typeof t.platformTokens.$inferSelect;

function toAccount<P extends Platform>(r: Row): Account<P> {
  return {
    businessId: r.businessId,
    platform: r.platform as P,
    tokenKind: r.tokenKind as TokenKind,
    scopes: r.scopes ? r.scopes.split(",") : [],
    assets: r.assets as AssetsFor<P>,
    simulated: r.simulated,
    status: r.status as AccountStatus,
    expiresAt: r.expiresAt,
    refreshedAt: r.refreshedAt,
    lastError: r.lastError,
    connectedAt: r.createdAt,
  };
}

async function row(businessId: string, platform: Platform): Promise<Row | undefined> {
  const [r] = await (await db())
    .select()
    .from(t.platformTokens)
    .where(and(eq(t.platformTokens.businessId, businessId), eq(t.platformTokens.platform, platform)));
  return r;
}

export async function getAccount<P extends Platform>(businessId: string, platform: P): Promise<Account<P> | null> {
  const r = await row(businessId, platform);
  return r ? toAccount<P>(r) : null;
}

export async function listAccounts(businessId: string): Promise<Account[]> {
  const rs = await (await db()).select().from(t.platformTokens).where(eq(t.platformTokens.businessId, businessId));
  return rs.map((r) => toAccount(r));
}

/** Unsealed tokens. Server-only; never pass the result to a client component or a log line. */
export async function getSecrets<P extends Platform>(businessId: string, platform: P): Promise<SecretsFor<P> | null> {
  const r = await row(businessId, platform);
  if (!r || r.status !== "active") return null;
  return unsealJson<SecretsFor<P>>(r.secretEnc);
}

/** Replace the sealed tokens (after a refresh) and optionally the expiry. */
export async function updateSecrets<P extends Platform>(
  businessId: string,
  platform: P,
  secrets: SecretsFor<P>,
  expiresAt: Date | null,
) {
  const now = new Date().toISOString();
  await (await db())
    .update(t.platformTokens)
    .set({
      secretEnc: sealJson(secrets),
      expiresAt: expiresAt ? expiresAt.toISOString() : null,
      refreshedAt: now,
      status: "active",
      lastError: null,
      updatedAt: now,
    })
    .where(and(eq(t.platformTokens.businessId, businessId), eq(t.platformTokens.platform, platform)));
}

export async function updateAssets<P extends Platform>(businessId: string, platform: P, assets: AssetsFor<P>) {
  const now = new Date().toISOString();
  await withTx(async (tx) => {
    await tx
      .update(t.platformTokens)
      .set({ assets, updatedAt: now })
      .where(and(eq(t.platformTokens.businessId, businessId), eq(t.platformTokens.platform, platform)));
    await replaceLinks(businessId, platform, assets, now);
  });
}

export async function markStatus(businessId: string, platform: Platform, status: AccountStatus, error?: string) {
  await (await db())
    .update(t.platformTokens)
    .set({ status, lastError: error ?? null, updatedAt: new Date().toISOString() })
    .where(and(eq(t.platformTokens.businessId, businessId), eq(t.platformTokens.platform, platform)));
}

/** Disconnect: tokens and routing are deleted (we keep nothing we no longer need). */
export async function removeAccount(businessId: string, platform: Platform) {
  await withTx(async (tx) => {
    await tx
      .delete(t.platformTokens)
      .where(and(eq(t.platformTokens.businessId, businessId), eq(t.platformTokens.platform, platform)));
    await tx
      .delete(t.platformLinks)
      .where(and(eq(t.platformLinks.businessId, businessId), inArray(t.platformLinks.kind, KINDS[platform])));
  });
}

/** Which business owns this Page / IG account / WhatsApp number? */
export async function businessFor(kind: LinkKind, externalId: string): Promise<string | null> {
  const [r] = await (await db())
    .select({ businessId: t.platformLinks.businessId })
    .from(t.platformLinks)
    .where(and(eq(t.platformLinks.kind, kind), eq(t.platformLinks.externalId, externalId)));
  return r?.businessId ?? null;
}

/** Active accounts whose token expires before `before` (refresh candidates). */
export async function accountsExpiringBefore(before: Date, limit = 500): Promise<Account[]> {
  const rs = await (await db())
    .select()
    .from(t.platformTokens)
    .where(
      and(
        eq(t.platformTokens.status, "active"),
        isNotNull(t.platformTokens.expiresAt),
        lt(t.platformTokens.expiresAt, before.toISOString()),
      ),
    )
    .limit(limit);
  return rs.map((r) => toAccount(r));
}

/** Active accounts not health-checked since `before` (non-expiring tokens still get revoked sometimes). */
export async function accountsCheckedBefore(before: Date, limit = 500): Promise<Account[]> {
  const rs = await (await db())
    .select()
    .from(t.platformTokens)
    .where(
      and(
        eq(t.platformTokens.status, "active"),
        sql`(${t.platformTokens.refreshedAt} IS NULL OR ${t.platformTokens.refreshedAt} < ${before.toISOString()})`,
      ),
    )
    .limit(limit);
  return rs.map((r) => toAccount(r));
}

// ---------------- inbound refs (who to reply to) ----------------

export type InboundRef = {
  businessId: string;
  externalId: string;
  channel: "instagram_dm" | "instagram_comment" | "facebook" | "whatsapp";
  accountId: string;
  senderId: string;
  commentId?: string | null;
  receivedAt: string;
};

export async function saveInboundRef(r: InboundRef) {
  await (await db())
    .insert(t.inboundRefs)
    .values({ ...r, commentId: r.commentId ?? null })
    .onConflictDoNothing();
}

export async function getInboundRef(businessId: string, externalId: string): Promise<InboundRef | null> {
  const [r] = await (await db())
    .select()
    .from(t.inboundRefs)
    .where(and(eq(t.inboundRefs.businessId, businessId), eq(t.inboundRefs.externalId, externalId)));
  return r ? ({ ...r, channel: r.channel as InboundRef["channel"] } satisfies InboundRef) : null;
}

// ---------------- OAuth states (CSRF) ----------------

export async function createOAuthState(businessId: string, kind: Platform, ttlMin = 15): Promise<string> {
  const { randomBytes } = await import("crypto");
  const state = randomBytes(24).toString("base64url");
  await (await db()).insert(t.oauthStates).values({
    state,
    businessId,
    kind,
    expiresAt: new Date(Date.now() + ttlMin * 60_000).toISOString(),
  });
  return state;
}

/** One use only. Returns the business it was made for, or null if unknown/expired/wrong kind. */
export async function consumeOAuthState(state: string, kind: Platform): Promise<string | null> {
  const [r] = await (await db()).delete(t.oauthStates).where(eq(t.oauthStates.state, state)).returning();
  if (!r || r.kind !== kind || new Date(r.expiresAt).getTime() < Date.now()) return null;
  return r.businessId;
}
