# MarketSaathi Autopilot: architecture & handoff

**Product:** "We do your marketing, and you can watch it happen." A small-business owner pays, connects
their accounts, and an AI agent runs their marketing every day: trend research, festival campaigns,
posts and Reels made from the owner's **real** photos and clips (never AI-faked people or footage),
publishing, Meta ads within hard budget caps, DM/WhatsApp replies, CRM follow-ups, Google Business
Profile and weekly reports. The owner sees every step in a live feed and approves choices.

Everything runs in **mock mode** by default (free, no accounts). `AI_MODE=live` + `ANTHROPIC_API_KEY`
switches AI calls to Claude. Real Instagram/Meta/WhatsApp/Google connections come later, behind
adapters, after those platforms approve the app.

## The demo story every module must support

Simran runs "Simran's Masale" (homemade Punjabi spices, Ludhiana). Diwali is ~3 weeks away.

1. **intel** finds "Diwali in 18 days, gift-hamper searches rising, a competitor launched a ₹699 box"
   and proposes 3 campaigns → `choose_campaign` task.
2. Simran picks "Diwali Gift Box ₹599" → campaign becomes active → **content** asks her for
   4 product photos + 3 short clips (`upload_media` task, with an exact shot list).
3. She uploads them → **content** turns photos into branded post images and clips into an edited 9:16
   Reel, writes captions → draft posts → **publishing** schedules them (`approve_post` tasks in
   approve-all mode).
4. **publishing** publishes at the scheduled times (simulated) and grows simulated metrics.
   **ads** boosts the best post within the ₹/day cap (`approve_ad`).
5. **crm** answers incoming DMs/WhatsApp (simulated), tags hot leads, broadcasts the Diwali offer
   to past customers (`approve_broadcast`), follows up and asks buyers for reviews.
6. **seo** posts the offer and Diwali hours on the Google profile and replies to reviews.
7. **reports** sends Sunday's summary: reach, messages, orders, ad spend, learnings, next week.

## Code map

| Path | What | Owner |
|---|---|---|
| `src/agent/contract.ts` | Tool/handler interfaces, `TOOL` names, `TASK_OWNER` | foundation (frozen) |
| `src/agent/registry.ts`, `context.ts` | Tool lookup, `runTool`, `resolveTask`, `ctx.call` | foundation (frozen) |
| `src/lib/types/core.ts` | Shared core slice: settings, activity, tasks, campaigns, posts | foundation (frozen) |
| `src/lib/store/core.ts` | `logActivity`, `createTask`, `addCampaign`, `addPost`, `needsApproval`, `agentNow` | foundation (frozen) |
| `src/lib/store/autopilot.ts` | `getAutopilot`, `updateAutopilot` (atomic): compatibility layer over the Postgres tables | foundation (frozen) |
| `src/lib/store/queries.ts` | Row-level reads for hot paths (feed, badge, lists): never load the whole state | foundation |
| `src/lib/db/**` | Postgres: `client.ts` (PGlite or `DATABASE_URL`), `migrations.ts`, `schema.ts` (Drizzle), `import-json.ts`, `index.ts` (users, credits, playbooks) | foundation |
| `src/lib/jobs/**` | Job queue (`enqueue`, `claim`, retries, dead-letter) and per-plan cost budgets | foundation |
| `src/lib/storage/**` | `storage()`: local disk now, S3/R2 via env | foundation |
| `src/agent/city-scout.ts`, `clock.ts`, `jobs.ts`, `worker.ts`, `owner.ts`, `lifecycle.ts` | Event-driven agent: shared city scans, scheduler clock, job handlers, worker pools, owner clicks as jobs | foundation |
| `src/lib/ai/structured.ts` | `askStructured()` live Claude helper, model constants | foundation (frozen) |
| `src/test/fixtures.ts` | `useTempDb()`, `createDemoUser()` for vitest | foundation (frozen) |
| `src/components/NavLinks.tsx`, `src/app/(app)/layout.tsx` | Navigation and app shell; every page is already linked | foundation (frozen) |
| `src/agent/tools/<module>.ts` | That module's tools + approval handlers | module |
| `src/lib/types/<slice>.ts` | That module's slice of state | module |

## Modules (one parallel session each)

| Session | Owns (may create/edit only these) | Tools (`TOOL.*`) | Resolves tasks |
|---|---|---|---|
| **core** | `src/agent/runtime/**`, `src/agent/scheduler.ts`, `src/app/api/agent/**`, `src/app/(app)/autopilot/**`, `src/app/(app)/approvals/**`, `src/app/(app)/settings/**`, `src/components/core/**` | none (orchestrates everyone) | none (generic approvals UI calls `resolveTask`) |
| **content** | `src/agent/tools/content.ts`, `src/lib/types/content.ts`, `src/lib/media/**`, `src/app/api/media/**`, `src/app/(app)/content/**`, `src/components/content/**` | requestMedia, createPostFromPhoto, editReelFromClips | upload_media |
| **publishing** | `src/agent/tools/publishing.ts`, `src/agent/tools/ads.ts`, `src/lib/types/publishing.ts`, `src/connectors/**`, `src/app/(app)/publishing/**`, `src/app/(app)/connections/**`, `src/components/publishing/**` | schedulePosts, publishDuePosts, collectMetrics, boostBestPost, optimizeAds | approve_post, approve_ad |
| **crm** | `src/agent/tools/crm.ts`, `src/lib/types/crm.ts`, `src/lib/crm/**`, `src/app/(app)/customers/**`, `src/components/crm/**` | processInbox, runFollowUps, broadcastOffer, requestReviews | approve_reply, approve_broadcast |
| **intel** | `src/agent/tools/intel.ts`, `src/lib/intel/**`, `src/app/(app)/insights/**`, `src/components/intel/**` | researchTrends, proposeCampaigns | choose_campaign |
| **seo-reports** | `src/agent/tools/seo.ts`, `src/agent/tools/reports.ts`, `src/lib/seo/**`, `src/app/(app)/local-seo/**`, `src/app/(app)/reports/**`, `src/components/seo/**` | updateGoogleProfile, replyToReviews, weeklyReport | approve_gbp_update |

`src/lib/types/intel.ts` is shared by **intel** (insights) and **seo-reports** (google, reports):
intel may only edit the `Insight` type; seo-reports may only edit `GoogleProfile` / `WeeklyReport`.

## Rules for every module session

1. **Stay in your lane.** Create or edit only the paths your row lists (plus tests next to them).
   Never edit frozen foundation files, `package.json`, `package-lock.json`, other modules' files,
   or the existing Phase 1 pages. If you need a contract change or a new npm dependency, don't make it:
   put it in your final report. Already installed: `sharp` (images), `zod`, `@anthropic-ai/sdk`,
   `vitest`. System `ffmpeg` is on PATH for video.
2. **Talk to other modules only through the contract:** `ctx.call(TOOL.x, input)` and approval tasks.
   Never import another module's tool file. Assume their tools may not exist yet (`ok:false`), so your
   code must degrade gracefully.
3. **Write state only via `ctx.update(fn)`**: your own slice, plus core through the
   `src/lib/store/core.ts` helpers. Do slow work (AI, ffmpeg, sharp, network) **before** `update()`.
4. **Every visible step logs activity** (`logActivity`) with a plain-language title the owner
   understands, e.g. "Made 3 Diwali campaign ideas", and an `href` to where they can see it.
5. **Respect autopilot mode** with `needsApproval(settings.mode, action)`. Ads must never exceed
   `settings.adDailyMaxInr` / `adMonthlyMaxInr`.
6. **Mock first, live second.** The mock path must be realistic (Indian small-business context,
   Hinglish OK) and deterministic enough to test. The live path uses `askStructured()` (AI) or
   connector adapters (APIs). Live paths can't be run without keys: type-check them and say so.
7. **Use `ctx.now`** (simulated clock), never `new Date()`, for agent logic.
8. **Test:** vitest tests next to your code using `useTempDb()` + `createDemoUser()`; run
   `npm test`, `npx tsc --noEmit`, `npm run lint`. Check your pages in the browser with `npm run dev`.
9. **UI style:** reuse the existing classes (`card`, `btn btn-primary`, `btn-ghost`, `input`) and
   colour tokens (`brand`, `brand-soft`, `accent`, `muted`, `line`, `ok`). Mobile-first. Simple words.
10. **Finish:** commit to your branch with clear messages; in your final report list what you built,
    test results, anything untested, and any contract/dependency change requests.

## Data & execution foundation (scale)

Full numbers and the launch checklist are in [SCALE.md](SCALE.md). Short version:

- **Postgres everywhere.** Locally and in tests it is PGlite (Postgres in WASM, stored in
  `data/pglite`, no install). Set `DATABASE_URL` and the same code talks to real Postgres. Schema
  changes go in `src/lib/db/migrations.ts` (append a new entry, never edit an old one) and
  `schema.ts`. `npm run db:migrate`, `npm run db:import` (one-time copy of `data/db.json`, also run
  automatically on first start when the database is empty).
- **One row per thing.** Activity, tasks, campaigns, posts, media, contacts, messages, insights,
  reports etc. each have their own table keyed by `(business_id, id)`. `updateAutopilot` still
  hands modules the familiar state object, but it diffs on save and writes only the rows that
  changed. Pages that run often should read through `src/lib/store/queries.ts` instead.
- **City Scout.** One scan per city (every `SCOUT_EVERY_HOURS`, default 6) gathers festivals, local
  moments, weather and the live web search into `city_signals`. A business's radar is a filter of
  its city's signals by category, so 1,000 shops in Ludhiana cost one scan, not 1,000.
- **Event-driven agent.** No more 15-minute loop over every business. A *new* urgent city signal
  fans out `wake_business` jobs (same city and category, spread over `WAKE_SPREAD_MIN`). Each
  business gets one `daily_routine` in its own staggered slot (07:00–10:59). Owner clicks
  (Run now, Approve, Skip days, Check now) become high-priority jobs and the page waits for them.
  Future Meta/WhatsApp webhooks enqueue `inbound` jobs; the handler already exists.
- **Job queue** (`jobs` table): `FOR UPDATE SKIP LOCKED` claim, idempotency keys, retries with
  exponential backoff, dead-letter, at most one running job per business (unique partial index),
  lease reaper, per-plan monthly cost budgets. `npm run worker` runs separate pools
  (`WORKER_POOLS=ai=2,media=1,publish=1`); `npm run dev` runs one in-process.
- **Rules for module code:** write via `updateAutopilot`/`ctx.update` (or a function in
  `queries.ts`); do slow work before the update; never call AI from a web request: enqueue a job.
  Store files through `storage()`, never with raw `fs` paths.
