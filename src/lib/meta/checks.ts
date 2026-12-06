import type { Account, MetaAssets, WhatsAppAssets } from "./accounts";
import { META_SCOPES } from "./config";

// Green ticks: what the API says about the owner's accounts after they connect. Pure, so the same rules
// run for practice (mock) accounts and real ones.

export type CheckId =
  | "fb_connected"
  | "permissions"
  | "page"
  | "page_tasks"
  | "instagram"
  | "ad_account"
  | "ad_payment"
  | "meta_webhooks"
  | "wa_connected"
  | "wa_verified"
  | "wa_payment"
  | "wa_webhooks";

export type Check = {
  id: CheckId;
  ok: boolean;
  label: string;
  /** What to do when not ok, in plain words. */
  fix?: string;
  /** Optional checks (ads) never block "ready". */
  optional?: boolean;
};

const ACTIVE_AD_ACCOUNT = 1; // Marketing API account_status: 1 = ACTIVE

export function metaChecks(acc: Account<"meta"> | null, opts: { wantsAds?: boolean } = {}): Check[] {
  if (!acc) return []; // nothing to verify until they connect
  const a: MetaAssets = acc.assets;
  const expired = acc.status !== "active";
  const missing = META_SCOPES.filter((s) => !acc.scopes.includes(s));
  const tasks = a.page?.tasks ?? [];
  const checks: Check[] = [
    {
      id: "fb_connected",
      ok: !expired,
      label: "Facebook connected to MarketSaathi",
      fix: expired ? "Facebook asked us to log in again. Tap “Reconnect”." : undefined,
    },
    {
      id: "permissions",
      ok: missing.length === 0,
      label: "All permissions allowed",
      fix: missing.length
        ? `Some ticks were turned off (${missing.join(", ")}). Tap “Reconnect” and leave every tick on.`
        : undefined,
    },
    {
      id: "page",
      ok: !!a.page,
      label: a.page ? `Facebook Page found: ${a.page.name}` : "Facebook Page found",
      fix: a.page ? undefined : "No Page was shared. Make a Page (step 2), then tap “Reconnect” and pick it.",
    },
    {
      id: "page_tasks",
      ok: !!a.page && tasks.includes("CREATE_CONTENT") && tasks.includes("MESSAGING"),
      label: "You can post and reply as the Page",
      fix: "Your Facebook account needs full control of the Page. Ask the Page admin to give you full control.",
    },
    {
      id: "instagram",
      ok: !!a.instagram,
      label: a.instagram ? `Instagram linked: @${a.instagram.username}` : "Instagram professional account linked to the Page",
      fix: a.instagram ? undefined : "Switch Instagram to professional and link it to your Page (step 3), then tap “Check again”.",
    },
    {
      id: "ad_account",
      ok: !!a.adAccount && a.adAccount.status === ACTIVE_AD_ACCOUNT,
      label: a.adAccount ? `Ad account ready: ${a.adAccount.name}` : "Ad account shared",
      fix: !a.adAccount
        ? "No ad account was shared. Tap “Reconnect” and tick your ad account."
        : "Your ad account is not active. Open Ads Manager and fix the warning shown there.",
      optional: !opts.wantsAds,
    },
    {
      id: "ad_payment",
      ok: !!a.adAccount?.hasPayment,
      label: "Payment method added for ads",
      fix: "Open Ads Manager → Billing → add UPI or a card (step 4). We never see your card.",
      optional: !opts.wantsAds,
    },
    {
      id: "meta_webhooks",
      ok: !!a.webhooksSubscribed,
      label: "New comments and messages reach your agent",
      fix: "Tap “Check again”. If it stays red, tap “Reconnect”.",
    },
  ];
  return checks;
}

export function whatsappChecks(acc: Account<"whatsapp"> | null): Check[] {
  if (!acc) return [];
  const a: WhatsAppAssets = acc.assets;
  return [
    {
      id: "wa_connected",
      ok: acc.status === "active",
      label: `WhatsApp connected: ${a.displayPhone}`,
      fix: acc.status === "active" ? undefined : "Tap “Reconnect WhatsApp”.",
    },
    { id: "wa_verified", ok: a.codeVerified, label: "Phone number verified with the OTP", fix: "Finish the OTP step in the WhatsApp popup." },
    {
      id: "wa_payment",
      ok: a.hasPayment,
      label: "Card added for WhatsApp offers",
      fix: "Replies are mostly free. To send offers, add a card in WhatsApp Manager → Payment methods.",
      optional: true,
    },
    { id: "wa_webhooks", ok: !!a.webhooksSubscribed, label: "Customer messages reach your agent", fix: "Tap “Check again”." },
  ];
}

/** Ready = connected and every required check is green. */
export function allGreen(checks: Check[]) {
  return checks.length > 0 && checks.every((c) => c.ok || c.optional);
}
