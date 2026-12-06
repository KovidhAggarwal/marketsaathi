# MarketSaathi at scale: 10 lakh businesses, ~4,000 towns

This document covers the data and execution foundation: how it is built, what the load test
measured, what the numbers mean at 10 lakh businesses, and what still has to change before launch.
Raw numbers are in [loadtest-results.json](loadtest-results.json) (re-run with `npm run loadtest`).

## Architecture

```
                  owner's phone / browser
                           │  (page loads read rows; clicks enqueue jobs and wait)
                           ▼
 ┌──────────────────── Next.js web app ─────────────────────┐        Meta / WhatsApp
 │  pages ── src/lib/store/queries.ts (row-level reads)      │ ◄───── POST /api/webhooks/inbound
 │  actions ─ src/agent/owner.ts ── enqueue(owner_action…)   │        (secret now; signatures later)
 │  (no AI, no ffmpeg in the request path)                   │
 └───────────────┬───────────────────────────────────────────┘
                 │ INSERT INTO jobs (idempotency key)
                 ▼
 ┌──────────────────────────── Postgres ────────────────────────────────────────┐
 │ orgs · users · memberships · businesses · credit_ledger · playbooks           │
 │ autopilot_settings · activity (partitioned by month) · tasks · campaigns     │
 │ posts · media · connections · ads · contacts · messages · broadcasts          │
 │ insights · reports · google_profiles · usage_monthly                          │
 │ cities · city_scans · city_signals · city_signal_keys                         │
 │ jobs (queue) · leases (clock, import) · workers (heartbeats)                  │
 └───────▲───────────────────────▲──────────────────────────▲───────────────────┘
         │ claim … FOR UPDATE    │ set-based INSERT…SELECT  │ row diffs
         │ SKIP LOCKED           │                          │
 ┌───────┴────────── npm run worker (N processes) ──────────┴───────────────────┐
 │ pools: ai (scout_city, wake_business, daily_routine, run_now, owner_action,   │
 │        inbound) · media (render_media) · publish (publish)                    │
 │ one process holds the "clock" lease and every 30 s enqueues:                 │
 │   scout_city    per city, in its 04:00–05:59 slot, re-scanned every 6 h       │
 │   daily_routine per business, in its 07:00–10:59 slot (hash of id)            │
 │   publish       per business with scheduled posts that are due                │
 │ City Scout finds a NEW urgent signal ─► one INSERT…SELECT wakes every         │
 │   business in that city + category (spread over WAKE_SPREAD_MIN)             │
 └────────────────────────────────────┬──────────────────────────────────────────┘
                                      │ fetchToLocal / commit
                                      ▼
                     storage(): local disk now · S3 / R2 / MinIO via env
```

Rules that keep it fast:

- **No per-business loops in the scheduler.** Every scheduling step is one SQL statement over an
  indexed set. The clock does constant work per tick, however many businesses there are.
- **Shared work happens once per city.** Festivals, local moments, weather and the live web search
  are gathered once per city, so a business's radar is a filter by category.
- **Writes touch only changed rows.** `updateAutopilot` diffs the state object it handed out and
  writes only the rows that changed (fractional `ord` keeps order without rewriting siblings).
- **At most one running job per business** (unique partial index), so two workers never run the
  same business at once. Idempotency keys make retries, double clicks and clock overlaps harmless.

## Load test (1,00,150 businesses, 50 cities, one simulated day)

Run on the developer laptop (Windows, Node 22) against **PGlite**: Postgres compiled to WASM,
single connection, in the same process as the load generator. Real Postgres on a server is faster
and parallel, so treat these as a floor. AI is mock, and mock calls sleep about 1 s on purpose.

Setup: 1,00,000 skeleton businesses seeded by SQL (Mumbai has the most at 14,142, Bhubaneswar the
fewest at 1,005), plus 150 full businesses that went through real onboarding, the Watchman and
daily routines.

| Step | Result |
|---|---|
| Seed 1 lakh businesses (SQL `generate_series`) | 21.7 s, 92 MB |
| 05:59 clock tick: enqueue City Scout for every city | 41 ms, 50 jobs |
| City Scout, 50 cities (gather, store, diff keys) | 1.57 s total, **31 ms/city**, 1,250 shared signals |
| Re-scan the same day | 28 ms, 0 new signals, 0 wake-ups (nothing new, nothing woken) |
| Worst-case fan-out: a new signal in **every** city wakes **everyone** | 8.1 s for 1,00,150 wake jobs |
| Fan-out in the biggest city (14k businesses), one statement | p50 1.4 s |
| Wake job (personalise city signals, update radar), 3,000 run | 75.7 ms/job, **792/min on one connection** |
| 11:00 clock tick: daily routines whose slot passed | 7.9 s, 1,00,150 jobs enqueued (once; the next tick enqueues 0) |
| Full daily routine (mock AI), 150 run | 1,023 ms/job (mostly the mock's sleep), 0 failures |
| Queue claim + complete, **any type** (a real worker), 2.2 lakh queued | **p50 9.1 ms, p95 15 ms** ≈ 6,600 jobs/min on one connection |
| Queue claim filtered to one type behind 1.4 lakh other queued jobs | p50 67 ms (see limits) |
| Clock tick with nothing due | p50 7.4 ms |

Hot read/write paths (sampled across the full businesses, with 1 lakh rows in every big table):

| Query | p50 | p95 |
|---|---|---|
| `getFeed` (live feed poll, row-level) | 10.7 ms | 17.5 ms |
| `countTasks` (pending badge on every page) | 2.0 ms | 3.2 ms |
| `getAutopilot` (whole state, compat layer) | 32.5 ms | 41.4 ms |
| `updateAutopilot` + one feed line (diff write) | 38.4 ms | 51.7 ms |
| `enqueue` with idempotency key | 2.3 ms | 4.0 ms |

Every hot query uses an index (EXPLAIN plans are in the results file): feed and pending use the
`(business_id, …)` primary key and indexes, fan-out uses `businesses_city_kind_idx`, and claim uses
`jobs_claim_idx` plus the running-per-business index.

**Size after the day: 228 MB in total.**

- `jobs`: 83 MB with 2.4 lakh rows, pruned after `JOBS_KEEP_DAYS`.
- `businesses`: 58 MB, `insights`: 38 MB, `autopilot_settings`: 15 MB.
- A full business is about **38.7 KB after its first day**; a skeleton business is under 1 KB.

## Extrapolating to 10 lakh businesses / 4,000 towns

| | Estimate | How |
|---|---|---|
| City scans per day | 16,000 (4,000 towns × 4) | one web search per town per day; the other scans reuse it |
| Wake-ups per day | a few per business on alert days, 0 on quiet days | only *new urgent* city signals fan out |
| Daily routines | 10 lakh in a 4-hour window ≈ **4,200/min** | slots 07:00–10:59 hashed by id |
| AI concurrency at peak | ≈ 1,750 jobs in flight if a live routine takes ~25 s | AI-bound: each worker process can keep 20–50 jobs waiting on the API |
| Worker processes | **~40–90 `ai` workers** at peak, a handful for media/publish | widen the routine window to 10–12 h to roughly halve this |
| Claude API rate | ≈ 20k requests/min at peak (≈5 calls per routine) | needs a high API tier, or a wider window plus the Batches API for non-urgent work |
| Queue | ≈ 30 lakh jobs/day, ~1 GB/day of job rows, ~7 GB kept | claim stays an index scan; prune finished jobs |
| Core data | ~1 GB for businesses/settings/orgs; ~40 GB for full businesses after day 1 | 38.7 KB × 10 lakh |
| Activity feed | ≈ 10–15 KB per business per day ⇒ **~300–450 GB per month** | the largest table by far: keep ~3 monthly partitions hot, detach older ones to cold storage |
| **AI cost** | **≈ ₹66 per business per month ⇒ ≈ ₹6.6 crore/month** | below |

AI cost per business per month (estimates in `src/lib/jobs/budget.ts`; ₹85/$; Haiku 5.5
$0.10/$0.50 and Sonnet 5.5 $2/$10 per million tokens; web search assumed at $10 per 1,000):

| Item | Paise/day | Note |
|---|---|---|
| Daily routine | 140 | ~4 Haiku calls + 0.3 Sonnet calls per day on average |
| Inbound replies | 25 | 5 messages a day × one Haiku draft |
| City Scout share | 5.6 | ₹14 per town per day ÷ ~250 businesses per town |
| Owner clicks | 50 | about one tool run per day |
| **Total** | **220.6 ⇒ ₹66.18/month** | |

For comparison, the old design (every business ran its own scout with web search) would cost
**₹420 per business per month** for scouting alone. Per-plan budgets (free ₹10, starter ₹80,
growth ₹150 per month) stop background work for a business that runs over. Owner clicks still run
and are charged in credits.

## What changes at launch

1. **Hosted Postgres.** Set `DATABASE_URL` and run `npm run db:migrate`, then `npm run db:import`
   once if migrating demo data. Use a pooler (PgBouncer / Supabase / Neon / RDS Proxy) and keep
   `DB_POOL_SIZE` × workers below the server's connection limit.
2. **Separate workers.** Set `WORKER_IN_PROCESS=0` on the web app and run `npm run worker` as its
   own service, scaling the `ai` pool with queue depth (`queueStats()`). Exactly one worker holds
   the clock at a time, through the lease.
3. **Object storage.** Set `STORAGE_DRIVER=s3` with R2/S3 credentials, and serve media from the
   bucket or a CDN instead of `/api/media/[id]`.
4. **Timezone.** Run every server with `TZ=Asia/Kolkata`; slots and "today" use local time.
5. **Activity retention.** Add a monthly job that creates partitions ahead of time (the migration
   does 3 months; `ensureActivityPartitions` runs at start) and detaches/archives old ones.
6. **Measured AI cost.** Record real token usage from `askStructured` into `usage_monthly` and
   replace the estimates in `budget.ts`. Check web-search pricing.
7. **Real webhooks.** Put Meta/WhatsApp adapters in front of `/api/webhooks/inbound`: verify the
   signature, map page/phone id → business, then enqueue.
8. **Admin view** for dead-lettered jobs (`retryDead()` exists, there's no UI yet) and queue depth alerts.

## Known limits

- **PGlite is single-process.** Locally, the web app and its in-process worker share one database.
  A separate `npm run worker` needs `DATABASE_URL` (real Postgres). The load test is a single
  connection, so concurrency gains on real Postgres are expected but **not measured**.
- **Type-filtered claims get slow behind a large backlog of other types in the same pool**
  (67 ms with 1.4 lakh other jobs queued). Workers claim all types of their pool by default,
  which is fast. If dedicated per-type workers are needed, add a `(pool, type, priority, run_at)`
  partial index or give that type its own pool.
- **Job timeouts can repeat work.** A job that times out is retried while its first attempt may
  still be finishing. Handlers are written to be safe to repeat (idempotent tools, dedupe by key),
  but a slow live AI call could run twice.
- **Compat layer cost.** `getAutopilot` loads up to ~15 tables (activity is capped at 500 rows).
  It is fine at 32 ms, but pages that run often should keep moving to `queries.ts`. The Google
  profile is still one JSON row per business.
- **S3 driver is untested** against a real bucket (SigV4 over `fetch`, no SDK). Live AI, live
  web search, Meta, WhatsApp and Google paths were not exercised (no keys, ₹0 rule).
- **Fan-out is per city + category kind.** Very large cities (Mumbai at 10 lakh scale ≈ 1.4 lakh
  businesses) produce big single INSERTs (~14 s); split by kind or batch if that matters.
