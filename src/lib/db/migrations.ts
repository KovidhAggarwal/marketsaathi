// Hand-written, append-only SQL migrations. Never edit a migration that has shipped: add a new one.
// Kept as TS strings (not .sql files) so they ship inside the Next.js server bundle and the worker.
// The Drizzle table definitions in ./schema.ts must match; src/lib/db/schema.test.ts checks that.

export type Migration = { id: string; sql: string };

/** Columns every per-business "collection" table shares (one row per array item of the old JSON state). */
const COLLECTION_COLS = `
  business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  id          text NOT NULL,
  ord         double precision NOT NULL,          -- array order (ascending = order the app sees)
  data        jsonb NOT NULL,                     -- the full item as the app's TypeScript type
  updated_at  timestamptz NOT NULL DEFAULT now()`;

const collection = (name: string, extraCols: string, indexes: string[] = []) => `
CREATE TABLE ${name} (${COLLECTION_COLS},
  ${extraCols}
  PRIMARY KEY (business_id, id)
);
CREATE INDEX ${name}_ord_idx ON ${name} (business_id, ord);
${indexes.join("\n")}`;

const INIT = `
-- ============ tenancy ============
CREATE TABLE orgs (
  id          text PRIMARY KEY,
  name        text NOT NULL,
  kind        text NOT NULL DEFAULT 'self',        -- self = one owner, agency = manages many businesses
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id          text PRIMARY KEY,
  name        text,
  phone       text,
  email       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
  org_id      text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  user_id     text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        text NOT NULL DEFAULT 'owner',       -- owner | admin | staff
  PRIMARY KEY (org_id, user_id)
);
CREATE INDEX memberships_user_idx ON memberships (user_id);

CREATE TABLE cities (
  city_key      text PRIMARY KEY,                  -- normalised: lower-case, single spaces
  name          text NOT NULL,
  state         text,
  scout_slot    smallint NOT NULL DEFAULT 0,       -- minute offset (staggers city scouting)
  businesses    integer NOT NULL DEFAULT 0,
  last_scout_at timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- One business = one autopilot customer. Its id is the legacy "userId" used across the app.
CREATE TABLE businesses (
  id             text PRIMARY KEY,
  org_id         text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  owner_user_id  text REFERENCES users(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  plan           text NOT NULL DEFAULT 'free',
  credits        integer NOT NULL DEFAULT 0,
  renews_on      text NOT NULL,
  onboarding     jsonb NOT NULL,
  profile        jsonb,
  brand_kit      jsonb,
  chosen_name    text,
  calendar       jsonb,
  checklist      jsonb NOT NULL DEFAULT '{}'::jsonb,
  city_key       text NOT NULL REFERENCES cities(city_key),
  category_key   text NOT NULL,
  category_kind  text NOT NULL,                    -- food | fashion | beauty | general
  daily_slot     smallint NOT NULL DEFAULT 420,    -- minute of the IST day the daily routine runs
  status         text NOT NULL DEFAULT 'active'    -- active | paused | churned
);
CREATE INDEX businesses_org_idx ON businesses (org_id);
CREATE INDEX businesses_city_kind_idx ON businesses (city_key, category_kind) WHERE status = 'active';
CREATE INDEX businesses_slot_idx ON businesses (daily_slot) WHERE status = 'active';

CREATE TABLE credit_ledger (
  id           bigserial PRIMARY KEY,
  business_id  text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  at           timestamptz NOT NULL DEFAULT now(),
  action       text NOT NULL,
  credits      integer NOT NULL,
  note         text NOT NULL DEFAULT ''
);
CREATE INDEX credit_ledger_biz_idx ON credit_ledger (business_id, id DESC);

-- Researched once per category, shared by every business.
CREATE TABLE playbooks (
  category_key text PRIMARY KEY,
  data         jsonb NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now()
);

-- ============ autopilot state ============
CREATE TABLE autopilot_settings (
  business_id         text PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  mode                text NOT NULL DEFAULT 'approve_all',
  paused              boolean NOT NULL DEFAULT false,
  ad_daily_max_inr    integer NOT NULL DEFAULT 300,
  ad_monthly_max_inr  integer NOT NULL DEFAULT 6000,
  notify_on_whatsapp  boolean NOT NULL DEFAULT true,
  clock_offset_days   integer NOT NULL DEFAULT 0,
  last_run_at         timestamptz,
  last_daily_on       date,                         -- IST date of the last daily routine (scheduler)
  extra               jsonb NOT NULL DEFAULT '{}'::jsonb, -- small leftovers: inbox cursors, watch state, notes
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- Append-only feed. Range-partitioned by month on "at" (agent clock) so old months can be detached
-- or dropped cheaply. Partitions are created ahead by ensureActivityPartitions(); DEFAULT catches the rest.
CREATE TABLE activity (
  business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  id          text NOT NULL,
  at          timestamptz NOT NULL,
  ord         double precision NOT NULL,
  kind        text NOT NULL,
  status      text NOT NULL,
  task_id     text,
  data        jsonb NOT NULL,
  PRIMARY KEY (business_id, id, at)
) PARTITION BY RANGE (at);
CREATE TABLE activity_default PARTITION OF activity DEFAULT;
CREATE INDEX activity_biz_ord_idx ON activity (business_id, ord);
CREATE INDEX activity_biz_at_idx ON activity (business_id, at DESC);

${collection(
  "tasks",
  `type text NOT NULL, status text NOT NULL, created_at timestamptz,`,
  [`CREATE INDEX tasks_pending_idx ON tasks (business_id, created_at DESC) WHERE status = 'pending';`],
)}
${collection("campaigns", `status text NOT NULL, start_date text, end_date text,`, [
  `CREATE INDEX campaigns_status_idx ON campaigns (business_id, status);`,
])}
${collection(
  "posts",
  `status text NOT NULL, kind text, campaign_id text, scheduled_for timestamptz, published_at timestamptz,`,
  [
    `CREATE INDEX posts_status_idx ON posts (business_id, status);`,
    `CREATE INDEX posts_due_idx ON posts (scheduled_for) WHERE status = 'scheduled';`,
  ],
)}
${collection("media", `kind text NOT NULL, storage_key text, size_bytes bigint, uploaded_at timestamptz,`, [
  `CREATE INDEX media_kind_idx ON media (business_id, kind);`,
])}
${collection("connections", `status text NOT NULL,`)}
${collection("ads", `status text NOT NULL, post_id text, spend_inr numeric NOT NULL DEFAULT 0,`, [
  `CREATE INDEX ads_active_idx ON ads (business_id) WHERE status = 'active';`,
])}
${collection("contacts", `name text, phone text, handle text, stage text NOT NULL, created_at timestamptz,`, [
  `CREATE INDEX contacts_stage_idx ON contacts (business_id, stage);`,
  `CREATE INDEX contacts_phone_idx ON contacts (business_id, phone) WHERE phone IS NOT NULL;`,
])}
${collection("messages", `contact_id text NOT NULL, at timestamptz, direction text, status text,`, [
  `CREATE INDEX messages_contact_idx ON messages (business_id, contact_id, ord);`,
])}
${collection("broadcasts", `status text NOT NULL,`)}
${collection("insights", `key text, source text NOT NULL, relevance text, expires_at timestamptz,`, [
  `CREATE INDEX insights_key_idx ON insights (business_id, key);`,
])}
${collection("reports", `week_start text,`)}

CREATE TABLE google_profiles (
  business_id text PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  data        jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- AI/infra spend per business per month (estimated in mock mode, measured in live mode).
CREATE TABLE usage_monthly (
  business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  month       text NOT NULL,                       -- YYYY-MM
  jobs        integer NOT NULL DEFAULT 0,
  ai_calls    integer NOT NULL DEFAULT 0,
  cost_paise  bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (business_id, month)
);

-- ============ shared city data (City Scout) ============
CREATE TABLE city_scans (
  city_key    text NOT NULL REFERENCES cities(city_key) ON DELETE CASCADE,
  day         text NOT NULL,                       -- YYYY-MM-DD (IST) the scan is for
  scanned_at  timestamptz NOT NULL DEFAULT now(),
  searched    boolean NOT NULL DEFAULT false,      -- live web search done for this day
  weather     boolean NOT NULL DEFAULT false,      -- real forecast included
  signals     integer NOT NULL DEFAULT 0,
  notes       text,
  PRIMARY KEY (city_key, day)
);

CREATE TABLE city_signals (
  city_key    text NOT NULL REFERENCES cities(city_key) ON DELETE CASCADE,
  day         text NOT NULL,
  kind        text NOT NULL,                       -- category kind it is written for, '*' = everyone
  key         text NOT NULL,                       -- stable dedupe key (same as Insight.key)
  source      text NOT NULL,
  relevance   text NOT NULL,
  data        jsonb NOT NULL,                      -- InsightDraft
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (city_key, day, kind, key)
);

-- First time a signal key was seen in a city: inserting here (ON CONFLICT DO NOTHING) tells the
-- scout which signals are NEW and need a wake-up fan-out.
CREATE TABLE city_signal_keys (
  city_key    text NOT NULL REFERENCES cities(city_key) ON DELETE CASCADE,
  kind        text NOT NULL,
  key         text NOT NULL,
  first_seen  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (city_key, kind, key)
);

-- ============ job queue ============
CREATE TABLE jobs (
  id              bigserial PRIMARY KEY,
  type            text NOT NULL,                   -- scout_city | wake_business | daily_routine | render_media | publish | ...
  pool            text NOT NULL,                   -- ai | media | publish
  business_id     text,                            -- concurrency key: at most one running job per business
  city_key        text,
  payload         jsonb NOT NULL DEFAULT '{}'::jsonb,
  state           text NOT NULL DEFAULT 'queued',  -- queued | running | done | failed | dead | skipped
  priority        smallint NOT NULL DEFAULT 0,     -- higher runs first (owner clicks > background)
  run_at          timestamptz NOT NULL DEFAULT now(),
  attempts        smallint NOT NULL DEFAULT 0,
  max_attempts    smallint NOT NULL DEFAULT 5,
  idempotency_key text UNIQUE,
  locked_by       text,
  locked_until    timestamptz,
  last_error      text,
  result          jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  started_at      timestamptz,
  finished_at     timestamptz
);
CREATE INDEX jobs_claim_idx ON jobs (pool, priority DESC, run_at) WHERE state = 'queued';
CREATE UNIQUE INDEX jobs_one_running_per_business ON jobs (business_id) WHERE state = 'running' AND business_id IS NOT NULL;
CREATE INDEX jobs_lease_idx ON jobs (locked_until) WHERE state = 'running';
CREATE INDEX jobs_dead_idx ON jobs (finished_at DESC) WHERE state = 'dead';
CREATE INDEX jobs_biz_idx ON jobs (business_id, created_at DESC) WHERE business_id IS NOT NULL;
CREATE INDEX jobs_finished_idx ON jobs (finished_at) WHERE state IN ('done', 'skipped');

-- Singleton leases (e.g. only one scheduler clock across all workers) and worker heartbeats.
CREATE TABLE leases (
  name        text PRIMARY KEY,
  holder      text NOT NULL,
  expires_at  timestamptz NOT NULL,
  state       jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE workers (
  id          text PRIMARY KEY,
  host        text,
  pools       text NOT NULL,
  in_process  boolean NOT NULL DEFAULT false,
  started_at  timestamptz NOT NULL DEFAULT now(),
  seen_at     timestamptz NOT NULL DEFAULT now(),
  jobs_done   integer NOT NULL DEFAULT 0
);
`;

// Meta connect: encrypted platform tokens, external id -> business routing for webhooks, OAuth
// CSRF states, and the platform ids of inbound messages (so replies go back to the right person).
const META_CONNECT = `
CREATE TABLE platform_tokens (
  business_id  text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  platform     text NOT NULL,                     -- meta (Page + Instagram + ads) | whatsapp
  token_kind   text NOT NULL,                     -- system_user | user | business
  secret_enc   text NOT NULL,                     -- AES-256-GCM sealed JSON of all tokens (never plain)
  scopes       text NOT NULL DEFAULT '',          -- comma-separated granted permissions
  assets       jsonb NOT NULL DEFAULT '{}'::jsonb, -- non-secret ids/names: page, ig, ad account, waba, phone
  simulated    boolean NOT NULL DEFAULT true,     -- practice login (META_MODE=mock)
  status       text NOT NULL DEFAULT 'active',    -- active | expired | revoked | error
  expires_at   timestamptz,                       -- null = does not expire (system-user / Page tokens)
  refreshed_at timestamptz,
  last_error   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id, platform)
);
CREATE INDEX platform_tokens_refresh_idx ON platform_tokens (expires_at) WHERE status = 'active';

CREATE TABLE platform_links (
  kind         text NOT NULL,                     -- fb_page | ig_user | waba | wa_phone | ad_account
  external_id  text NOT NULL,
  business_id  text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, external_id)
);
CREATE INDEX platform_links_business_idx ON platform_links (business_id);

CREATE TABLE oauth_states (
  state        text PRIMARY KEY,
  business_id  text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  kind         text NOT NULL,                     -- meta | whatsapp
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL
);

CREATE TABLE inbound_refs (
  business_id  text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  external_id  text NOT NULL,                     -- platform message / comment id (= InboundMessage.externalId)
  channel      text NOT NULL,                     -- instagram_dm | instagram_comment | facebook | whatsapp
  account_id   text NOT NULL,                     -- our side: page id, ig user id or phone number id
  sender_id    text NOT NULL,                     -- their side: PSID, IGSID or WhatsApp number
  comment_id   text,                              -- set for comments: replies go to this comment
  received_at  timestamptz NOT NULL,
  PRIMARY KEY (business_id, external_id)
);
CREATE INDEX inbound_refs_sender_idx ON inbound_refs (business_id, channel, sender_id, received_at DESC);
`;

// Marketing School: lesson progress + Marketing Coach chat, one row per business.
const SCHOOL = `
CREATE TABLE school_state (
  business_id  text PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  progress     jsonb NOT NULL DEFAULT '{}'::jsonb,  -- lessonId -> LessonProgress
  chat         jsonb NOT NULL DEFAULT '[]'::jsonb,  -- last MAX_STORED_MESSAGES coach messages
  updated_at   timestamptz NOT NULL DEFAULT now()
);
`;

export const MIGRATIONS: Migration[] = [
  { id: "0001_init", sql: INIT },
  { id: "0002_meta_connect", sql: META_CONNECT },
  { id: "0003_school", sql: SCHOOL },
];
