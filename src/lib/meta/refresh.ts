import { updateAutopilot } from "@/lib/store/autopilot";
import { logActivity } from "@/lib/store/core";
import type { ConnectionKey } from "@/lib/types/publishing";
import {
  accountsCheckedBefore,
  accountsExpiringBefore,
  getSecrets,
  markStatus,
  updateSecrets,
  type Account,
} from "./accounts";
import { liveConfig } from "./config";
import { debugToken, exchangeLongLived } from "./live";

// Daily token care (job type `refresh_tokens`):
//  - user tokens (~60 days) are exchanged for a fresh long-lived one when < 10 days are left;
//  - system-user / business tokens don't expire but can be revoked: health-checked once a day;
//  - a token Meta rejects turns the connection red and tells the owner to tap Reconnect.

export const REFRESH_AHEAD_DAYS = 10;
const DAY = 86_400_000;

export type RefreshOutcome = "refreshed" | "checked" | "expired" | "skipped";

const KEYS: Record<Account["platform"], ConnectionKey[]> = { meta: ["facebook", "instagram", "metaAds"], whatsapp: ["whatsapp"] };

async function markExpired(acc: Account, reason: string) {
  await markStatus(acc.businessId, acc.platform, "expired", reason);
  await updateAutopilot(acc.businessId, (s) => {
    for (const k of KEYS[acc.platform]) {
      const c = s.publishing.connections.find((x) => x.key === k);
      if (c && c.status === "connected") c.status = "error";
    }
    logActivity(s, {
      kind: "system",
      status: "failed",
      title: `${acc.platform === "meta" ? "Facebook" : "WhatsApp"} needs you to reconnect`,
      detail: "Meta stopped accepting our access (password change, removed access, or 60 days without use). Open Connections and tap Reconnect. Until then your agent will not post or reply there.",
      href: "/connections",
    });
  });
}

export async function refreshOne(acc: Account, now = new Date()): Promise<RefreshOutcome> {
  const secrets = await getSecrets(acc.businessId, acc.platform);
  if (!secrets) return "skipped";
  const exp = acc.expiresAt ? new Date(acc.expiresAt).getTime() : null;

  if (acc.simulated) {
    if (exp !== null && exp <= now.getTime()) {
      await markExpired(acc, "Practice token expired");
      return "expired";
    }
    // Practice tokens renew like a long-lived user token would.
    await updateSecrets(acc.businessId, acc.platform, secrets, exp !== null ? new Date(now.getTime() + 60 * DAY) : null);
    return exp !== null ? "refreshed" : "checked";
  }

  const cfg = liveConfig();
  if (!cfg.ok) return "skipped";
  try {
    if (exp !== null && exp <= now.getTime()) {
      await markExpired(acc, "Token expired");
      return "expired";
    }
    if (acc.tokenKind === "user" && exp !== null && exp - now.getTime() < REFRESH_AHEAD_DAYS * DAY) {
      const t = await exchangeLongLived(cfg.cfg, secrets.accessToken);
      const info = await debugToken(cfg.cfg, t.access_token);
      await updateSecrets(acc.businessId, acc.platform, { ...secrets, accessToken: t.access_token }, info.expiresAt);
      return "refreshed";
    }
    const info = await debugToken(cfg.cfg, secrets.accessToken);
    if (!info.valid) {
      await markExpired(acc, "Meta says the token is no longer valid");
      return "expired";
    }
    await updateSecrets(acc.businessId, acc.platform, secrets, info.expiresAt);
    return "checked";
  } catch (err) {
    await markStatus(acc.businessId, acc.platform, "active", err instanceof Error ? err.message.slice(0, 300) : "refresh failed");
    throw err;
  }
}

/** The daily sweep. Returns counts per outcome. */
export async function refreshDueTokens(now = new Date()) {
  const due = new Map<string, Account>();
  for (const a of await accountsExpiringBefore(new Date(now.getTime() + REFRESH_AHEAD_DAYS * DAY))) due.set(`${a.businessId}:${a.platform}`, a);
  for (const a of await accountsCheckedBefore(new Date(now.getTime() - DAY / 2))) due.set(`${a.businessId}:${a.platform}`, a);
  const counts: Record<RefreshOutcome | "error", number> = { refreshed: 0, checked: 0, expired: 0, skipped: 0, error: 0 };
  for (const a of due.values()) {
    try {
      counts[await refreshOne(a, now)]++;
    } catch {
      counts.error++;
    }
  }
  return counts;
}
