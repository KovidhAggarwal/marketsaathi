import {
  bigint,
  bigserial,
  boolean,
  date,
  doublePrecision,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

// Typed Drizzle view of the tables created by ./migrations.ts (the SQL there is the source of truth;
// schema.test.ts fails if the two drift apart). Only columns are declared here: indexes, partitions
// and constraints live in the migrations.

const tz = (name: string) => timestamp(name, { withTimezone: true, mode: "string" });

export const orgs = pgTable("orgs", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  kind: text("kind").notNull().default("self"),
  createdAt: tz("created_at").notNull().defaultNow(),
});

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name"),
  phone: text("phone"),
  email: text("email"),
  createdAt: tz("created_at").notNull().defaultNow(),
});

export const memberships = pgTable(
  "memberships",
  {
    orgId: text("org_id").notNull(),
    userId: text("user_id").notNull(),
    role: text("role").notNull().default("owner"),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.userId] })],
);

export const cities = pgTable("cities", {
  cityKey: text("city_key").primaryKey(),
  name: text("name").notNull(),
  state: text("state"),
  scoutSlot: smallint("scout_slot").notNull().default(0),
  businesses: integer("businesses").notNull().default(0),
  lastScoutAt: tz("last_scout_at"),
  createdAt: tz("created_at").notNull().defaultNow(),
});

export const businesses = pgTable("businesses", {
  id: text("id").primaryKey(),
  orgId: text("org_id").notNull(),
  ownerUserId: text("owner_user_id"),
  createdAt: tz("created_at").notNull().defaultNow(),
  plan: text("plan").notNull().default("free"),
  credits: integer("credits").notNull().default(0),
  renewsOn: text("renews_on").notNull(),
  onboarding: jsonb("onboarding").notNull(),
  profile: jsonb("profile"),
  brandKit: jsonb("brand_kit"),
  chosenName: text("chosen_name"),
  calendar: jsonb("calendar"),
  checklist: jsonb("checklist").notNull().default({}),
  cityKey: text("city_key").notNull(),
  categoryKey: text("category_key").notNull(),
  categoryKind: text("category_kind").notNull(),
  dailySlot: smallint("daily_slot").notNull().default(420),
  status: text("status").notNull().default("active"),
});

export const creditLedger = pgTable("credit_ledger", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  businessId: text("business_id").notNull(),
  at: tz("at").notNull().defaultNow(),
  action: text("action").notNull(),
  credits: integer("credits").notNull(),
  note: text("note").notNull().default(""),
});

export const playbooks = pgTable("playbooks", {
  categoryKey: text("category_key").primaryKey(),
  data: jsonb("data").notNull(),
  updatedAt: tz("updated_at").notNull().defaultNow(),
});

export const schoolState = pgTable("school_state", {
  businessId: text("business_id").primaryKey(),
  progress: jsonb("progress").notNull().default({}),
  chat: jsonb("chat").notNull().default([]),
  updatedAt: tz("updated_at").notNull().defaultNow(),
});

export const autopilotSettings = pgTable("autopilot_settings", {
  businessId: text("business_id").primaryKey(),
  mode: text("mode").notNull().default("approve_all"),
  paused: boolean("paused").notNull().default(false),
  adDailyMaxInr: integer("ad_daily_max_inr").notNull().default(300),
  adMonthlyMaxInr: integer("ad_monthly_max_inr").notNull().default(6000),
  notifyOnWhatsapp: boolean("notify_on_whatsapp").notNull().default(true),
  clockOffsetDays: integer("clock_offset_days").notNull().default(0),
  lastRunAt: tz("last_run_at"),
  lastDailyOn: date("last_daily_on", { mode: "string" }),
  extra: jsonb("extra").notNull().default({}),
  updatedAt: tz("updated_at").notNull().defaultNow(),
});

export const activity = pgTable(
  "activity",
  {
    businessId: text("business_id").notNull(),
    id: text("id").notNull(),
    at: tz("at").notNull(),
    ord: doublePrecision("ord").notNull(),
    kind: text("kind").notNull(),
    status: text("status").notNull(),
    taskId: text("task_id"),
    data: jsonb("data").notNull(),
  },
  (t) => [primaryKey({ columns: [t.businessId, t.id, t.at] })],
);

/** Shared columns of every per-business collection table. */
const collectionCols = () => ({
  businessId: text("business_id").notNull(),
  id: text("id").notNull(),
  ord: doublePrecision("ord").notNull(),
  data: jsonb("data").notNull(),
  updatedAt: tz("updated_at").notNull().defaultNow(),
});

export const tasks = pgTable(
  "tasks",
  { ...collectionCols(), type: text("type").notNull(), status: text("status").notNull(), createdAt: tz("created_at") },
  (t) => [primaryKey({ columns: [t.businessId, t.id] })],
);

export const campaigns = pgTable(
  "campaigns",
  { ...collectionCols(), status: text("status").notNull(), startDate: text("start_date"), endDate: text("end_date") },
  (t) => [primaryKey({ columns: [t.businessId, t.id] })],
);

export const posts = pgTable(
  "posts",
  {
    ...collectionCols(),
    status: text("status").notNull(),
    kind: text("kind"),
    campaignId: text("campaign_id"),
    scheduledFor: tz("scheduled_for"),
    publishedAt: tz("published_at"),
  },
  (t) => [primaryKey({ columns: [t.businessId, t.id] })],
);

export const media = pgTable(
  "media",
  {
    ...collectionCols(),
    kind: text("kind").notNull(),
    storageKey: text("storage_key"),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    uploadedAt: tz("uploaded_at"),
  },
  (t) => [primaryKey({ columns: [t.businessId, t.id] })],
);

export const connections = pgTable(
  "connections",
  { ...collectionCols(), status: text("status").notNull() },
  (t) => [primaryKey({ columns: [t.businessId, t.id] })],
);

export const ads = pgTable(
  "ads",
  {
    ...collectionCols(),
    status: text("status").notNull(),
    postId: text("post_id"),
    spendInr: numeric("spend_inr", { mode: "number" }).notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.businessId, t.id] })],
);

export const contacts = pgTable(
  "contacts",
  {
    ...collectionCols(),
    name: text("name"),
    phone: text("phone"),
    handle: text("handle"),
    stage: text("stage").notNull(),
    createdAt: tz("created_at"),
  },
  (t) => [primaryKey({ columns: [t.businessId, t.id] })],
);

export const messages = pgTable(
  "messages",
  {
    ...collectionCols(),
    contactId: text("contact_id").notNull(),
    at: tz("at"),
    direction: text("direction"),
    status: text("status"),
  },
  (t) => [primaryKey({ columns: [t.businessId, t.id] })],
);

export const broadcasts = pgTable(
  "broadcasts",
  { ...collectionCols(), status: text("status").notNull() },
  (t) => [primaryKey({ columns: [t.businessId, t.id] })],
);

export const insights = pgTable(
  "insights",
  {
    ...collectionCols(),
    key: text("key"),
    source: text("source").notNull(),
    relevance: text("relevance"),
    expiresAt: tz("expires_at"),
  },
  (t) => [primaryKey({ columns: [t.businessId, t.id] })],
);

export const reports = pgTable(
  "reports",
  { ...collectionCols(), weekStart: text("week_start") },
  (t) => [primaryKey({ columns: [t.businessId, t.id] })],
);

export const googleProfiles = pgTable("google_profiles", {
  businessId: text("business_id").primaryKey(),
  data: jsonb("data").notNull(),
  updatedAt: tz("updated_at").notNull().defaultNow(),
});

export const usageMonthly = pgTable(
  "usage_monthly",
  {
    businessId: text("business_id").notNull(),
    month: text("month").notNull(),
    jobs: integer("jobs").notNull().default(0),
    aiCalls: integer("ai_calls").notNull().default(0),
    costPaise: bigint("cost_paise", { mode: "number" }).notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.businessId, t.month] })],
);

export const cityScans = pgTable(
  "city_scans",
  {
    cityKey: text("city_key").notNull(),
    day: text("day").notNull(),
    scannedAt: tz("scanned_at").notNull().defaultNow(),
    searched: boolean("searched").notNull().default(false),
    weather: boolean("weather").notNull().default(false),
    signals: integer("signals").notNull().default(0),
    notes: text("notes"),
  },
  (t) => [primaryKey({ columns: [t.cityKey, t.day] })],
);

export const citySignals = pgTable(
  "city_signals",
  {
    cityKey: text("city_key").notNull(),
    day: text("day").notNull(),
    kind: text("kind").notNull(),
    key: text("key").notNull(),
    source: text("source").notNull(),
    relevance: text("relevance").notNull(),
    data: jsonb("data").notNull(),
    createdAt: tz("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.cityKey, t.day, t.kind, t.key] })],
);

export const citySignalKeys = pgTable(
  "city_signal_keys",
  {
    cityKey: text("city_key").notNull(),
    kind: text("kind").notNull(),
    key: text("key").notNull(),
    firstSeen: tz("first_seen").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.cityKey, t.kind, t.key] })],
);

export const jobs = pgTable("jobs", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  type: text("type").notNull(),
  pool: text("pool").notNull(),
  businessId: text("business_id"),
  cityKey: text("city_key"),
  payload: jsonb("payload").notNull().default({}),
  state: text("state").notNull().default("queued"),
  priority: smallint("priority").notNull().default(0),
  runAt: tz("run_at").notNull().defaultNow(),
  attempts: smallint("attempts").notNull().default(0),
  maxAttempts: smallint("max_attempts").notNull().default(5),
  idempotencyKey: text("idempotency_key").unique(),
  lockedBy: text("locked_by"),
  lockedUntil: tz("locked_until"),
  lastError: text("last_error"),
  result: jsonb("result"),
  createdAt: tz("created_at").notNull().defaultNow(),
  startedAt: tz("started_at"),
  finishedAt: tz("finished_at"),
});

export const leases = pgTable("leases", {
  name: text("name").primaryKey(),
  holder: text("holder").notNull(),
  expiresAt: tz("expires_at").notNull(),
  state: jsonb("state").notNull().default({}),
});

export const workers = pgTable("workers", {
  id: text("id").primaryKey(),
  host: text("host"),
  pools: text("pools").notNull(),
  inProcess: boolean("in_process").notNull().default(false),
  startedAt: tz("started_at").notNull().defaultNow(),
  seenAt: tz("seen_at").notNull().defaultNow(),
  jobsDone: integer("jobs_done").notNull().default(0),
});

// ============ Meta connect (migration 0002) ============
export const platformTokens = pgTable(
  "platform_tokens",
  {
    businessId: text("business_id").notNull(),
    platform: text("platform").notNull(),
    tokenKind: text("token_kind").notNull(),
    secretEnc: text("secret_enc").notNull(),
    scopes: text("scopes").notNull().default(""),
    assets: jsonb("assets").notNull().default({}),
    simulated: boolean("simulated").notNull().default(true),
    status: text("status").notNull().default("active"),
    expiresAt: tz("expires_at"),
    refreshedAt: tz("refreshed_at"),
    lastError: text("last_error"),
    createdAt: tz("created_at").notNull().defaultNow(),
    updatedAt: tz("updated_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.businessId, t.platform] })],
);

export const platformLinks = pgTable(
  "platform_links",
  {
    kind: text("kind").notNull(),
    externalId: text("external_id").notNull(),
    businessId: text("business_id").notNull(),
    createdAt: tz("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.kind, t.externalId] })],
);

export const oauthStates = pgTable("oauth_states", {
  state: text("state").primaryKey(),
  businessId: text("business_id").notNull(),
  kind: text("kind").notNull(),
  createdAt: tz("created_at").notNull().defaultNow(),
  expiresAt: tz("expires_at").notNull(),
});

export const inboundRefs = pgTable(
  "inbound_refs",
  {
    businessId: text("business_id").notNull(),
    externalId: text("external_id").notNull(),
    channel: text("channel").notNull(),
    accountId: text("account_id").notNull(),
    senderId: text("sender_id").notNull(),
    commentId: text("comment_id"),
    receivedAt: tz("received_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.businessId, t.externalId] })],
);
