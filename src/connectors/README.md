# Platform connectors

All talk to Instagram, Facebook, WhatsApp, Google and Meta Ads goes through `PlatformConnector`
(`types.ts`): `publishPost`, `getMetrics`, `createAd`, `updateAd`, `getAdStats`.

| File | What | Status |
|---|---|---|
| `simulated.ts` | `SimulatedConnector`: deterministic seeded numbers at Indian small-business scale. Post reach grows over ~3 days (fast first day, long tail); ad results follow India CPM ₹45–90 and CTR ~0.9–2.1%. | **Used today** (mock mode, ₹0) |
| `meta-graph.ts` | Instagram + Facebook Page content publishing and insights | Skeleton, type-checked only |
| `meta-marketing.ts` | Meta Marketing API: campaign → ad set → creative → ad (boost a post), pause, budget, insights | Skeleton, type-checked only |
| `whatsapp-cloud.ts` | WhatsApp Cloud API: text replies and template broadcasts (for the crm module) | Skeleton, type-checked only |
| `google-business.ts` | Google Business Profile local posts and review replies (for the seo module) | Skeleton, type-checked only |
| `index.ts` | `getConnector(state)`: simulated unless a connection is real; `CONNECTIONS` catalog for the UI | |

Real adapters throw `NotConnectedError` until credentials exist. `getConnector` only returns the real
one when a `Connection` has `simulated: false`, which nothing sets yet: that needs real OAuth (Facebook
Login / Google OAuth) and per-customer token storage, built after platform approval.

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
`META_GRAPH_VERSION` (default `v23.0`). Production needs per-customer tokens stored encrypted, not env vars.
