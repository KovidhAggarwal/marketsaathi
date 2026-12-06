import { metaAdsCredentialsFromEnv, type MetaAdsCredentials } from "@/connectors/meta-marketing";
import { metaGraphCredentialsFromEnv, type MetaGraphCredentials } from "@/connectors/meta-graph";
import type { MetaMessagingCredentials } from "@/connectors/meta-messaging";
import { whatsAppCredentialsFromEnv, type WhatsAppCredentials } from "@/connectors/whatsapp-cloud";
import { getAccount, getSecrets } from "./accounts";

// Per-business credentials for the real adapters, unsealed from the vault at call time. Env vars stay as
// a single-tenant fallback for testing with one's own Page. Server-only.

export async function graphCredentials(businessId: string): Promise<MetaGraphCredentials | null> {
  const acc = await getAccount(businessId, "meta");
  const sec = await getSecrets(businessId, "meta");
  if (!acc || acc.simulated || !sec || !acc.assets.page) return metaGraphCredentialsFromEnv();
  return {
    pageId: acc.assets.page.id,
    pageAccessToken: sec.pageToken ?? sec.accessToken,
    igUserId: acc.assets.instagram?.id,
  };
}

export async function messagingCredentials(businessId: string): Promise<MetaMessagingCredentials | null> {
  const g = await graphCredentials(businessId);
  return g ? { pageId: g.pageId, pageAccessToken: g.pageAccessToken } : null;
}

export async function adsCredentials(businessId: string): Promise<MetaAdsCredentials | null> {
  const acc = await getAccount(businessId, "meta");
  const sec = await getSecrets(businessId, "meta");
  if (!acc || acc.simulated || !sec || !acc.assets.adAccount || !acc.assets.page) return metaAdsCredentialsFromEnv();
  return { accessToken: sec.accessToken, adAccountId: acc.assets.adAccount.id.replace(/^act_/, ""), pageId: acc.assets.page.id };
}

export async function whatsappCredentials(businessId: string): Promise<WhatsAppCredentials | null> {
  const acc = await getAccount(businessId, "whatsapp");
  const sec = await getSecrets(businessId, "whatsapp");
  if (!acc || acc.simulated || !sec) return whatsAppCredentialsFromEnv();
  return { accessToken: sec.accessToken, phoneNumberId: acc.assets.phoneNumberId };
}
