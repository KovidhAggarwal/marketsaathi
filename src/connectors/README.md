# Platform connectors

All talk to Instagram, Facebook, WhatsApp, Google and Meta Ads goes through `PlatformConnector`
(`types.ts`): `publishPost`, `getMetrics`, `createAd`, `updateAd`, `getAdStats`.

| File | What | Status |
|---|---|---|
| `simulated.ts` | `SimulatedConnector`: deterministic seeded numbers at Indian small-business scale. Post reach grows over ~3 days (fast first day, long tail); ad results follow India CPM ₹45–90 and CTR ~0.9–2.1%. | **Used today** (mock mode, ₹0) |
| `meta-graph.ts` | Instagram + Facebook Page publishing (photo, carousel, Reel, story) and insights | Live path type-checked; per-business tokens from the vault |
| `meta-messaging.ts` | Replies on Messenger, IG Direct and comments | Live path type-checked |
| `meta-marketing.ts` | Meta Marketing API: campaign → ad set → creative → ad (boost a post), pause, budget, insights | Skeleton, type-checked only |
| `whatsapp-cloud.ts` | WhatsApp Cloud API: text replies and template broadcasts (for the crm module) | Skeleton, type-checked only |
| `google-business.ts` | Google Business Profile local posts and review replies (for the seo module) | Skeleton, type-checked only |
| `index.ts` | `getConnector(state, key, businessId)`: simulated unless the connection is real; `RealConnector(businessId)` unseals that business's tokens per call | |

**Connecting accounts** lives in `src/lib/meta/` (see docs/META-CONNECT.md): practice login (default,
`META_MODE=mock`) or Facebook Login for Business + WhatsApp Embedded Signup (`META_MODE=live`), tokens
sealed with AES-256-GCM in `platform_tokens`, webhook routing in `platform_links`, delivery of agent
replies in `deliver.ts`, daily `refresh_tokens` job. A connection made through the real login has
`simulated: false`, which switches `getConnector` to the real adapters for that business only.

## What each platform must approve first

| Connection | Permissions / approvals | Notes |
|---|---|---|
| Instagram | Meta App Review: `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights` (+ `instagram_manage_messages` for DMs), `pages_show_list`, `business_management`. Business Verification. | IG account must be Business/Creator and linked to a Facebook Page. 50 API posts / 24h. Media must be a public HTTPS URL, so we need public media hosting (S3/R2 signed URLs) before going live. |
| Facebook Page | `pages_manage_posts`, `pages_read_engagement`, `pages_show_list` (+ `pages_messaging` for Messenger). | Long-lived Page token from Facebook Login for Business. |
| Meta Ads | `ads_management`, `ads_read` with **Advanced Access**; Business Verification. | Owner's ad account needs a payment method (UPI/card). Budgets are in paise. Meta can overspend a daily budget by up to 25% on one day, so the agent enforces the owner's caps itself and pauses early. |
| WhatsApp | `whatsapp_business_messaging`, `whatsapp_business_management`; Business Verification; a registered phone number; each broadcast template approved by Meta. | Free text only within 24h of the customer's last message; otherwise templates (billed per conversation). |
| Google Business Profile | OAuth scope `https://www.googleapis.com/auth/business.manage`; apply for Business Profile API access (quota is 0 until Google approves). | Owner must be owner/manager of the verified profile. |

## Env vars the skeletons read (single-tenant testing only)

`META_PAGE_ACCESS_TOKEN`, `META_PAGE_ID`, `META_IG_USER_ID`, `META_ADS_ACCESS_TOKEN`, `META_AD_ACCOUNT_ID`,
`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `GOOGLE_ACCESS_TOKEN`, `GBP_ACCOUNT_ID`, `GBP_LOCATION_ID`,
`META_GRAPH_VERSION` (default `v27.0`). These are only a single-tenant fallback; real customers' tokens come
from the vault (`src/lib/meta/credentials.ts`).
