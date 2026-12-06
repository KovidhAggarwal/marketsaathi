# Connect and run it for me: what Meta allows

How MarketSaathi connects a non-technical shop owner's Facebook Page, Instagram, WhatsApp and Meta ads,
and what the agent may and may not do on their behalf.

Facts below were checked against Meta's own pages on **6 Dec 2026** (Graph API **v27.0** was the version
shown). Meta moved most docs from `/docs/...` to `/documentation/...`; old links still redirect. Re-check
before launch: Meta changes permissions and prices often.

---

## 1. The honest answer to "make my accounts and run them"

| The owner asked for | Can an app do it? | What MarketSaathi does instead |
|---|---|---|
| Create a Facebook profile | **No.** Meta's Terms require each person to "only create one account (your own)" and to not share a password or give others access to the account. Accounts made by automation also hit phone/ID checks and CAPTCHAs. [Meta Terms](https://www.facebook.com/terms.php) | Coach: "use your own Facebook, or make one yourself on your phone". |
| Create a Facebook Page, Instagram account, Business Portfolio | **No public API** for a third-party app to create these for someone. (Marketing API Full Access can create Pages only for the app's own business, not customers.) [Marketing API authorization](https://developers.facebook.com/documentation/ads-commerce/marketing-api/get-started/authorization) | Screen-by-screen setup coach with deep links and "I did it" buttons, then the API checks it worked. |
| Create a WhatsApp Business number | **Only the owner can do it, inside Meta's own Embedded Signup popup.** They pick or create the business portfolio and WhatsApp account, then enter and verify their number. [Embedded Signup](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview) | One button opens Meta's popup. Meta sends the OTP to the owner's phone. We never see it. |
| Log in with my password and do it for me | **No.** The Terms forbid sharing passwords, and Meta forbids apps to "proxy, request or collect" usernames or passwords. [Meta Terms](https://www.facebook.com/terms.php) | **We never ask for, see or store a Meta password.** We only get tokens from Meta's own login dialog. |
| Scrape or click around Facebook with a bot | **No.** No collecting data "using automated means" without Meta's permission. [Meta Terms](https://www.facebook.com/terms.php) | Only official Graph / Marketing / WhatsApp Cloud APIs. |
| Post, reply, run ads after connecting | **Yes**, through official APIs, once the owner taps "Continue" in Meta's login and MarketSaathi passes App Review. | The agent does it, inside the owner's rules (Agent Settings) and budget caps, and logs every action to the Live Feed. |

So the agentic part is: **coach the setup (the owner does 4–5 short things themselves on their phone),
then one-tap connect, then the agent runs everything.**

---

## 2. One-tap connect

### Facebook Login for Business (Page + Instagram + ad account in one dialog)
- Meta's preferred login for tech providers that build marketing, messaging and selling tools. In the App
  Dashboard you make a **configuration** (token type, assets, permissions). Each gets a **Configuration ID**,
  passed as `config_id` instead of `scope` in the login dialog.
  [FB Login for Business](https://developers.facebook.com/docs/facebook-login/facebook-login-for-business)
- Two token types:
  - **User access token**: tied to the owner's personal account and its access. Short-lived by default.
  - **System-user (Business Integration System User) access token**: tied to the owner's business portfolio,
    only the assets they delegated. Tech Providers only, authorization-code grant only, and **never expires
    by default**. This is what we want for an agent that works while the owner sleeps.
- Requires a **business-type app**, **Advanced Access** to serve businesses we do not own, and ongoing review.
- All the permissions below are available for both token types.

### Token lifetimes and refresh
- Default User and Page tokens are short-lived (hours). Long-lived User tokens last about **60 days**.
  Exchange server-side only (it carries the app secret):
  `GET /oauth/access_token?grant_type=fb_exchange_token&client_id=…&client_secret=…&fb_exchange_token=…`.
  An expired token cannot be exchanged, so the owner must log in again.
  [Long-lived tokens](https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived)
- Page tokens fetched with a long-lived User token (`GET /{user-id}/accounts`) **have no expiry date**. They
  stop working only if the owner loses their Page role, changes their password or removes the app.
- If a permission goes unused for **90 days**, the owner must grant it again.
  [Permissions](https://developers.facebook.com/documentation/development/permissions)
- **What we built:** a daily `refresh_tokens` job. System-user and Page tokens are only health-checked. User
  tokens are exchanged when under 10 days are left. If refresh fails, the connection goes red, the Live Feed
  says "Please tap Reconnect", and the agent stops posting to that account.

### WhatsApp Embedded Signup (needs Tech Provider status)
- In Meta's popup the owner: accepts terms, grants access, selects or creates a business portfolio, selects or
  creates a WhatsApp account, enters and **verifies their phone number**, and sets a display name. Meta returns
  `waba_id`, `phone_number_id` and a short-lived **code** that our server exchanges for a business token, then
  registers the number and subscribes our app to its webhooks.
  [Embedded Signup](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview)
- **Coexistence:** an owner already using the **WhatsApp Business app** can keep the same number and keep using
  the app on their phone. Important for Indian shops whose customers already have that number.
- If we are not a Solution Partner (or partnered with one), the owner must **add a payment method** to their
  WhatsApp account before messaging. Onboarded clients add a card in WhatsApp Manager.
  [Become a Tech Provider](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers)
- Testing: Meta provides a **sandbox account** (valid 90 days, one at a time) so we can run Embedded Signup
  without making real portfolios or numbers.

### Permissions we request and their review needs
App Review is needed for any user without a role on our app. **Business Verification is required for every
app that requests Advanced Access.** [Permissions](https://developers.facebook.com/documentation/development/permissions),
[App Review](https://developers.facebook.com/docs/app-review)

| Permission | Used for | Needs |
|---|---|---|
| `pages_show_list` | List the owner's Pages so they pick their shop | Advanced Access |
| `pages_read_engagement` | Read Page posts, followers, comments | Advanced Access (dependency of most below) |
| `pages_manage_posts` | Publish, edit and delete Page posts, photos and videos | Advanced Access |
| `pages_manage_metadata` | Subscribe the Page to our webhooks | Advanced Access |
| `pages_manage_engagement` | Reply to and hide comments on the Page | Advanced Access |
| `pages_messaging` | Reply in Messenger | Advanced Access |
| `instagram_basic` | Read the IG professional account | Advanced Access |
| `instagram_content_publish` | Publish feed posts, Reels, stories, carousels | Advanced Access |
| `instagram_manage_comments` | Read and reply to comments | Advanced Access |
| `instagram_manage_messages` | Read and reply to IG Direct | Advanced Access |
| `ads_management` (+ `ads_read`) | Create and boost ads, pause, budget, insights | Advanced Access + Marketing API **Full Access** tier (renamed from "Advanced"; threshold now 500 API calls in 15 days) |
| `business_management` | Read the owner's business portfolio and assets | Advanced Access |
| `whatsapp_business_management` | Read the owner's WhatsApp account, manage templates | Advanced Access (Tech Provider) |
| `whatsapp_business_messaging` | Send and receive WhatsApp messages | Advanced Access (Tech Provider) |
| `catalog_management` | Products for Shops / Instagram Shopping (later) | Advanced Access |

App Review limits: 3 submissions in progress, 15 per rolling 30 days (30 for a business portfolio). Meta rejects
the whole submission if its reviewer cannot get into the app, so ship a **review login** with demo data.

### Webhooks and signature verification
- Setup handshake: Meta calls `GET ?hub.mode=subscribe&hub.challenge=…&hub.verify_token=…`. We check
  `hub.verify_token` equals our `META_WEBHOOK_VERIFY_TOKEN` and echo back `hub.challenge`.
- Every event POST carries `X-Hub-Signature-256: sha256=<hex>`, the HMAC-SHA256 of the **raw request body**
  keyed with the **app secret**. We verify it in constant time before parsing.
- Meta batches up to 1000 updates and retries failed deliveries for up to **36 hours**, so the server must
  **de-duplicate**. We use the job queue's idempotency key `inbound:<business>:<message id>`.
  [Webhooks getting started](https://developers.facebook.com/docs/graph-api/webhooks/getting-started)
- Routing: `entry[].id` is the Page id (object `page`), the IG account id (object `instagram`) or the WABA id
  with `value.metadata.phone_number_id` (object `whatsapp_business_account`). The `platform_links` table maps
  those ids to a business.

---

## 3. Publishing facts the agent must respect

- **Instagram:** professional account (Business or Creator). Container flow: `POST /{ig-id}/media`, check
  `status_code` until `FINISHED` (videos), then `POST /{ig-id}/media_publish`. `media_type` is `VIDEO`, `REELS`
  or `STORIES` for video; carousels use `is_carousel_item`. **JPEG is the only image format.** No shopping tags
  or filters. **100 API-published posts per 24 hours** (a carousel counts as one), checked at
  `/{ig-id}/content_publishing_limit`. Meta fetches media from a **public URL**, so local files must be hosted
  first (`PUBLIC_BASE_URL` + `storage()` / R2). A Page that needs Page Publishing Authorization blocks
  publishing until the owner completes it.
  [IG content publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing)
- **Instagram API with Instagram Login** works without a Facebook Page, but "cannot access ads or tagging".
  Scopes: `instagram_business_basic`, `instagram_business_content_publish`, `instagram_business_manage_messages`,
  `instagram_business_manage_comments`. We use the **Facebook Login for Business** path instead, because the
  owner wants ads too. [IG with Instagram Login](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login)
- **Messenger + IG Direct:** businesses may reply inside a **standard messaging window**: 24 hours for most user
  actions, **up to 7 days** after someone's first message from a Click-to-Messenger or Click-to-Direct ad. Replies
  inside the window may be promotional. Outside it, only specific message tags are allowed.
  [Messaging policy](https://developers.facebook.com/documentation/business-messaging/messenger-platform/policy)

## 4. WhatsApp: 24-hour window and India prices

- Free-form (non-template) messages **only inside an open 24-hour customer service window**, which opens or
  resets every time the customer messages. To reach someone first, or later, use a Meta-approved **template**.
  [Pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- Since **1 July 2025** Meta charges **per delivered message** (not per conversation), by category and
  recipient country. Messages from customers are free.
- Free: everything inside a **free entry point window** (after a click-to-WhatsApp ad or Page CTA), **utility
  templates sent inside an open service window** (free since 1 July 2025), and the **first 1,000 service
  messages per business number per month**.
- **India rate card (INR, effective 1 Oct 2026)** from Meta's official INR list-rate sheet linked on the pricing page:

  | Category | ₹ per delivered message |
  |---|---|
  | Marketing (offers, festival broadcasts) | **0.8631** |
  | Utility (order updates) | 0.115 (free inside the service window) |
  | Authentication (OTP) | 0.115 (international: 2.4971) |
  | Service (free-form replies; after the first 1,000/month) | 0.115 |

  Meta has announced new rate cards for **1 Jan 2027**, so re-check before launch. The crm module's estimate of
  ~₹0.8 per marketing broadcast message still holds.

## 5. Facebook Marketplace: no public listing API for shops

- There is **no public API to post a normal seller's Marketplace listing.** The only listing API is the
  **Marketplace Partnership** program ("eligible third-party partners", **certain countries**). Its Item API
  (`POST /{catalog-id}/items_batch`) targets partner inventory such as vehicles, rentals and real estate, and
  sends buyers to the partner's website.
  [Marketplace Partnerships](https://developers.facebook.com/docs/marketplace/partnerships),
  [Item API](https://developers.facebook.com/docs/marketplace/partnerships/itemAPI)
- The official commerce route is the **Commerce Platform**: catalogs that feed Shops, Marketplace and Instagram
  Shopping. **Shops ads now use offsite checkout**: buyers find products on Facebook or Instagram and pay on the
  seller's website. Needs `catalog_management`.
  [Commerce Platform](https://developers.facebook.com/documentation/ads-commerce/commerce-platform)
- **The honest alternative we built:** a **Marketplace helper**. The agent writes the listing (title, price,
  description in Hinglish, best photo, category). The owner taps **Copy** and then **Open Marketplace**
  (`facebook.com/marketplace/create/item`), pastes, and posts from their own account (about 1 minute). Buyer
  messages arrive in Messenger, where the agent can reply once the Page is connected. Later: a product catalog
  through `catalog_management` for Shops ads and Instagram product tags.

## 6. Ads

- Marketing API tiers were renamed: "Standard Access" is now **Limited Access** (default) and "Advanced Access"
  is now **Full Access** (after App Review; threshold is now 500 Marketing API calls in the past 15 days).
  Business Verification is required. Ads also run in **WhatsApp Status** through the Marketing API.
  [Marketing API authorization](https://developers.facebook.com/documentation/ads-commerce/marketing-api/get-started/authorization)
- The owner's ad account needs a payment method (UPI or card) that **they** add in Ads Manager. We never touch
  card details. The agent enforces the owner's daily and monthly caps itself (Meta can overspend a daily budget
  on a single day) and pauses early.

---

## 7. What we built (mock by default, ₹0)

| Piece | Where |
|---|---|
| Setup coach (checks what the owner has, screen-by-screen steps, deep links, "I did it", green ticks verified via API) | `/connections`, `/connections/coach` (chat style, one question at a time), `src/lib/meta/coach.ts` |
| Practice Meta login (clearly labelled, no Facebook involved) | `/connections/practice-login` |
| OAuth connect / disconnect, live and mock | `src/lib/meta/oauth.ts`, `src/app/api/connect/meta/*` |
| Encrypted token vault (AES-256-GCM) in Postgres | migration `0002_meta_connect`, `src/lib/meta/vault.ts`, `src/lib/meta/accounts.ts` |
| Token refresh job | job type `refresh_tokens`, daily clock sweep, `src/lib/meta/refresh.ts` |
| Publishing (post, Reel, story to FB + IG) as `publish` jobs | `src/connectors/meta-graph.ts`, per-business credentials via `RealConnector` |
| Comments, DMs, WhatsApp replies and templates | `src/connectors/meta-messaging.ts`, `whatsapp-cloud.ts`, delivery in `src/lib/meta/deliver.ts` |
| Ads within budget caps | existing `src/agent/tools/ads.ts` + `meta-marketing.ts` with per-business credentials |
| Webhooks with signature check and id → business mapping, enqueueing `inbound` jobs | `/api/webhooks/meta`, `/api/webhooks/whatsapp`, `src/lib/meta/webhooks.ts` |
| One-click composer: write once, tick channels, preview + checks per channel, post now / schedule / best time; one `publish` job per channel with its own status and Retry | `/publishing/compose`, `src/agent/composer.ts`, `src/lib/publishing/composer-rules.ts` (see §10) |
| Owner control | Agent Settings mode decides what the agent does alone vs asks first. Every connect, refresh, inbound and delivery is in the Live Feed. |

Mode: `META_MODE=mock` (default) or `live` (needs the env vars in `.env.example`). In mock mode the practice
login returns fake ids and tokens, which are still encrypted and stored exactly like real ones, and the
webhook routes accept practice events signed with a local secret.

---

## 8. Launch checklist (what the MarketSaathi team must do on Meta's side)

**Company and app**
- [ ] Meta developer account and a **Business** type app, linked to MarketSaathi's business portfolio.
- [ ] Privacy policy URL, terms URL, app icon, category, and a **data deletion** URL or callback.
- [ ] **Business Verification** of MarketSaathi's company (name, address, phone, website, documents).
- [ ] Add products: Facebook Login for Business, Webhooks, Instagram, Messenger, Marketing API, WhatsApp.
- [ ] Create a Login for Business **configuration** (system-user token, never expires; assets: Pages, IG
      accounts, ad accounts; permissions from §2). Put its id in `META_LOGIN_CONFIG_ID`.
- [ ] Redirect URI `https://<domain>/api/connect/meta/callback` in Valid OAuth Redirect URIs.
- [ ] Webhooks: callback `https://<domain>/api/webhooks/meta` (objects `page`: `feed`, `messages`;
      `instagram`: `comments`, `messages`) and `https://<domain>/api/webhooks/whatsapp` (`messages`). Set
      `META_WEBHOOK_VERIFY_TOKEN`.
- [ ] Public media hosting (R2/S3 with `PUBLIC_BASE_URL`): Meta must fetch JPEGs and MP4s by URL.

**App Review** (each permission needs a written use case and a screencast; give the reviewer a test login)
- [ ] `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `pages_manage_metadata`,
      `pages_manage_engagement`, `pages_messaging`
- [ ] `instagram_basic`, `instagram_content_publish`, `instagram_manage_comments`, `instagram_manage_messages`
- [ ] `business_management`, `ads_management`, `ads_read`, then request the Marketing API **Full Access** tier
- [ ] `public_profile` Advanced Access (required before a Login for Business app goes live)

**WhatsApp Tech Provider**
- [ ] App Dashboard → Use cases → WhatsApp → **Tech Provider onboarding** (needs Business Verification first).
- [ ] Two videos: a message sent from our app and received in WhatsApp, and a template created from our app
      (or the API Setup cURL and WhatsApp Manager alternatives).
- [ ] Advanced Access to `whatsapp_business_messaging` and `whatsapp_business_management`.
- [ ] Embedded Signup configuration id in `WHATSAPP_ES_CONFIG_ID`; enable **coexistence** onboarding.
- [ ] Decide: own Tech Provider (each owner adds a card) or partner with a Solution Partner (credit line).
- [ ] Create base templates (order update = utility, festival offer = marketing) in Hindi and English.

**Before the first real owner**
- [ ] Set `TOKEN_ENCRYPTION_KEY` (32 random bytes, base64) in the host's secret store, never in git.
- [ ] Run the whole flow with a Meta **test user**, a test Page and a WhatsApp **sandbox** account.
- [ ] Check §2–§6 against Meta's pages again (prices change on 1 Jan 2027).

## 9. What the shop owner must do themselves (the coach walks them through each)

1. Have their **own** Facebook login (made by them, on their phone).
2. Create a **Facebook Page** for the shop (about 5 min).
3. Switch Instagram to a **professional** (Business) account and link it to the Page (about 5 min).
4. Install **WhatsApp Business** on the shop number, or keep the one they already use (coexistence).
5. In Ads Manager, add a **payment method** (UPI or card) to their ad account, only if they want ads.
6. Tap **Connect with Facebook** and press Continue, then **Connect WhatsApp** and type the OTP Meta sends.

Everything after that (posting, replying, boosting within the caps) is the agent's job.

---

## 10. One-click composer: where one post can and cannot go

The owner writes a post once on `/publishing/compose` (photo, carousel, Reel/video or story), ticks
channels, checks one preview per channel, and presses **Post now**, **Schedule** or **Best time**. No Meta
Business Suite needed. Facts checked on 6 Dec 2026:

| Channel tick | What happens | Limits we check before queueing |
|---|---|---|
| Facebook Page | `POST /{page-id}/photos`, `/feed`, `/videos` or Reels/story upload | ~480 chars before "See more" (warn), at most 3 hashtags in the suggested caption |
| Instagram feed / Reel / story (same tick; the post kind decides) | Container + `media_publish` | Professional account linked to a Page; **JPEG only**; feed ratio 4:5 to 1.91:1; Reels/stories 9:16 (warn); carousel 2–10; caption 2,200 chars; 30 hashtags; **100 API posts per 24 h** (carousel = 1), see §3 |
| Google Business Profile | `POST .../localPosts` with `summary` + `media[{mediaFormat: PHOTO}]` ([Posts data](https://developers.google.com/my-business/content/posts-data)) | **Photo posts only** (no Reel, story or carousel); 1,500 chars; hashtags dropped |
| WhatsApp | **Not a status post.** A broadcast to opted-in customers, shown with its cost | ₹0.8631 per delivered marketing message in India (§4), charged by Meta; 1,024-char media caption |

**Jobs and statuses.** Each ticked channel is its own `publish` job with payload `{postId, channel}` and
idempotency key `publish:<postId>:<channel>:<slot>`. A failure retries with backoff (4 tries), then the job
goes to the dead-letter state and the channel shows **failed** with a **Retry** button (a fresh job with a
new key). The post shows one badge per channel (scheduled / queued / retrying / posted / failed) on Posts &
Ads, the Content Calendar and the Live Feed. Scheduled posts are picked up by the clock's publish sweep, which
fans them out into channel jobs. To practise failures locally: `SIM_PUBLISH_FAIL=google`.

**Approval.** Owner-written posts publish straight away (the owner already approved by pressing the button).
Posts the agent writes still follow the Agent Settings mode.

### What no app can post to (shown in the composer too)

- **Personal Facebook profiles.** The [permissions reference](https://developers.facebook.com/docs/permissions)
  has no `publish_actions` or `user_posts` any more; the only publishing permission left for users,
  `publish_video`, covers live video. Apps post to **Pages** only.
- **Facebook Groups.** `publish_to_groups` and `groups_access_member_info` were deprecated in v19.0 and removed
  from all versions on **22 April 2024**
  ([v19.0 changelog](https://developers.facebook.com/docs/graph-api/changelog/version19.0)).
- **Facebook Marketplace.** No public listing API (§5); the Connections page has a copy-and-open helper.
- **WhatsApp Status.** No API to post a Status; only Status *ads* through the Marketing API (§6). We offer a
  broadcast to opted-in customers instead.
- **Personal Instagram accounts.** Publishing needs a professional (Business or Creator) account, and on the
  Facebook Login path it must be linked to a Facebook Page
  ([IG content publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing)).

