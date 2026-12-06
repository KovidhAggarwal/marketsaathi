// `npm run loadtest` — seed N simulated businesses across 50 cities in a fresh on-disk PGlite,
// run a simulated day through the real queue/scheduler/handlers, and measure throughput, DB size,
// hot query latency and the estimated AI cost per business. Results: docs/loadtest-results.json.
//
//   LOADTEST_BUSINESSES=100000   bulk businesses (light rows: onboarding only)
//   LOADTEST_FULL=150            "full" businesses that run the whole mock daily routine
//   LOADTEST_WAKE_SAMPLE=3000    wake_business jobs actually executed (Watchman check)
//   LOADTEST_NOOP=20000          jobs claimed+completed with a no-op handler (raw queue throughput)
import { mkdirSync, rmSync, writeFileSync } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { performance } from "perf_hooks";

process.env.AI_MODE = "mock";
process.env.WAKE_SPREAD_MIN = "0";
process.env.WATCH_REAL_WEATHER = "0";
process.env.PUBLISH_SWEEP = "0";
process.env.DAILY_MIN_HOUR = "0";
process.env.PGLITE_DIR ??= path.join(process.cwd(), "data", "loadtest-pglite");
process.env.MS_UPLOADS_DIR ??= path.join(process.cwd(), "data", "loadtest-uploads");
delete process.env.DATABASE_URL;

const N = Number(process.env.LOADTEST_BUSINESSES ?? 100_000);
const FULL = Number(process.env.LOADTEST_FULL ?? 150);
const WAKE_SAMPLE = Number(process.env.LOADTEST_WAKE_SAMPLE ?? 3_000);
const NOOP = Number(process.env.LOADTEST_NOOP ?? 20_000);

const CITIES = [
  "Mumbai", "Delhi", "Bengaluru", "Hyderabad", "Ahmedabad", "Chennai", "Kolkata", "Surat", "Pune", "Jaipur",
  "Lucknow", "Kanpur", "Nagpur", "Indore", "Thane", "Bhopal", "Visakhapatnam", "Patna", "Vadodara", "Ghaziabad",
  "Ludhiana", "Agra", "Nashik", "Faridabad", "Meerut", "Rajkot", "Varanasi", "Srinagar", "Aurangabad", "Dhanbad",
  "Amritsar", "Allahabad", "Ranchi", "Howrah", "Coimbatore", "Jabalpur", "Gwalior", "Vijayawada", "Jodhpur", "Madurai",
  "Raipur", "Kota", "Guwahati", "Chandigarh", "Solapur", "Bareilly", "Moradabad", "Mysuru", "Jalandhar", "Bhubaneswar",
];
const CATEGORIES: [string, string, string][] = [
  ["Spices", "Homemade masalas and pickles", "food"],
  ["Sweets", "Mithai and dry-fruit boxes", "food"],
  ["Bakery", "Cakes and cookies", "food"],
  ["Clothing", "Kurtas and suits", "fashion"],
  ["Jewellery", "Handmade earrings", "fashion"],
  ["Skincare", "Natural soaps and scrubs", "beauty"],
  ["Candles", "Scented candles", "beauty"],
  ["Gifts", "Custom gift hampers", "general"],
];

type Timing = { name: string; n: number; p50: number; p95: number; max: number };
const timings: Timing[] = [];
const ms = (t0: number) => Math.round((performance.now() - t0) * 10) / 10;
async function timeIt<T>(name: string, n: number, fn: (i: number) => Promise<T>) {
  const xs: number[] = [];
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    await fn(i);
    xs.push(performance.now() - t0);
  }
  xs.sort((a, b) => a - b);
  const q = (p: number) => Math.round(xs[Math.min(xs.length - 1, Math.floor(p * xs.length))] * 100) / 100;
  const t = { name, n, p50: q(0.5), p95: q(0.95), max: q(1) };
  timings.push(t);
  console.log(`  ${name}: p50 ${t.p50} ms, p95 ${t.p95} ms, max ${t.max} ms (n=${n})`);
  return t;
}

async function main() {
  rmSync(process.env.PGLITE_DIR!, { recursive: true, force: true });
  rmSync(process.env.MS_UPLOADS_DIR!, { recursive: true, force: true });
  mkdirSync(process.env.MS_UPLOADS_DIR!, { recursive: true });

  const { sql } = await import("drizzle-orm");
  const { rows, closeDb, createUser, scoutSlotFor, normaliseCity } = await import("@/lib/db");
  const { MockProvider } = await import("@/lib/ai/mock");
  const { Worker } = await import("@/agent/worker");
  const { clockTick } = await import("@/agent/clock");
  const { enqueue, claim, complete, queueStats } = await import("@/lib/jobs/queue");
  const { JOB_COST_PAISE } = await import("@/lib/jobs/budget");
  const { getFeed } = await import("@/agent/runtime/feed");
  const { getAutopilot, updateAutopilot } = await import("@/lib/store/autopilot");
  const { logActivity } = await import("@/lib/store/core");
  const { countTasks } = await import("@/lib/store/queries");
  const { localISODate } = await import("@/lib/festivals");

  const results: Record<string, unknown> = { at: new Date().toISOString(), node: process.version, driver: "pglite (single process, WASM)", businesses: N, cities: CITIES.length };
  const log = (k: string, v: unknown) => {
    results[k] = v;
    console.log(`${k}:`, typeof v === "object" ? JSON.stringify(v) : v);
  };
  const dbSize = async () => Number((await rows<{ s: string }>(sql`SELECT pg_database_size(current_database()) AS s`))[0].s);
  const mb = (b: number) => Math.round((b / 1048576) * 10) / 10;

  // ---------------- 1. seed ----------------
  console.log(`\n1) Seeding ${N.toLocaleString("en-IN")} businesses in ${CITIES.length} cities...`);
  let t0 = performance.now();
  const cityValues = CITIES.map((c) => sql`(${normaliseCity(c)}, ${c}, ${scoutSlotFor(normaliseCity(c))}, 0)`);
  await rows(sql`INSERT INTO cities (city_key, name, scout_slot, businesses) VALUES ${sql.join(cityValues, sql`, `)} RETURNING city_key`);
  const cityArr = sql.raw(`ARRAY[${CITIES.map((c) => `'${normaliseCity(c)}'`).join(",")}]`);
  const cityNameArr = sql.raw(`ARRAY[${CITIES.map((c) => `'${c}'`).join(",")}]`);
  const catArr = sql.raw(`ARRAY[${CATEGORIES.map((c) => `'${c[0]}'`).join(",")}]`);
  const prodArr = sql.raw(`ARRAY[${CATEGORIES.map((c) => `'${c[1]}'`).join(",")}]`);
  const kindArr = sql.raw(`ARRAY[${CATEGORIES.map((c) => `'${c[2]}'`).join(",")}]`);
  const CHUNK = 20_000;
  for (let from = 1; from <= N; from += CHUNK) {
    const to = Math.min(N, from + CHUNK - 1);
    // City index skewed towards big cities (squared golden-ratio sequence), category round-robin.
    await rows(sql`
      WITH s AS (
        SELECT i, 1 + floor(50 * power((i * 0.6180339887) - floor(i * 0.6180339887), 2))::int AS ci, 1 + (i % 8) AS ki
        FROM generate_series(${from}::int, ${to}::int) i
      ), o AS (
        INSERT INTO orgs (id, name) SELECT 'lt-' || i, 'Business ' || i FROM s RETURNING id
      )
      INSERT INTO businesses (id, org_id, renews_on, plan, credits, onboarding, chosen_name, city_key, category_key, category_kind, daily_slot)
      SELECT 'lt-' || i, 'lt-' || i, '2027-01-01', (ARRAY['free','starter','growth'])[1 + (i % 3)], 100,
        jsonb_build_object('ownerName', 'Owner ' || i, 'businessName', 'Business ' || i, 'product', (${prodArr})[ki],
          'category', (${catArr})[ki], 'city', (${cityNameArr})[ci], 'targetCustomer', 'Local families', 'priceRange', '₹150–₹600',
          'monthlyBudget', '₹3,000', 'language', 'Hindi + English', 'story', 'Family recipe since 1998.'),
        'Business ' || i, (${cityArr})[ci], lower((${catArr})[ki]), (${kindArr})[ki], 420 + ((i * 7919) % 240)
      FROM s RETURNING id`);
    await rows(sql`INSERT INTO autopilot_settings (business_id) SELECT 'lt-' || i FROM generate_series(${from}::int, ${to}::int) i RETURNING business_id`);
  }
  await rows(sql`UPDATE cities c SET businesses = x.n FROM (SELECT city_key, count(*) n FROM businesses GROUP BY city_key) x WHERE x.city_key = c.city_key RETURNING c.city_key`);
  const seedMs = ms(t0);
  const perCity = await rows<{ city_key: string; n: number }>(sql`SELECT city_key, businesses AS n FROM cities ORDER BY businesses DESC`);
  log("seed", { ms: seedMs, dbMB: mb(await dbSize()), biggestCity: perCity[0], smallestCity: perCity[perCity.length - 1] });

  // "Full" businesses: real onboarding (profile + brand kit) so the whole mock routine can run.
  const ai = new MockProvider();
  const fullIds: string[] = [];
  const kits = new Map<string, { profile: Awaited<ReturnType<typeof ai.brandProfile>>; brandKit: unknown }>();
  t0 = performance.now();
  for (let i = 0; i < FULL; i++) {
    const cat = CATEGORIES[i % CATEGORIES.length];
    const onboarding = {
      ownerName: `Full Owner ${i}`, businessName: `Full Biz ${i}`, product: cat[1], category: cat[0], city: CITIES[i % CITIES.length],
      targetCustomer: "Working families", priceRange: "₹150–₹400", monthlyBudget: "₹5,000", language: "Hindi + English", story: "Started at home.",
    };
    // The mock AI sleeps ~1.5 s per call to feel real; reuse one profile/kit per category.
    const cached = kits.get(cat[0]) ?? { profile: await ai.brandProfile(onboarding), brandKit: undefined as unknown };
    if (!cached.brandKit) cached.brandKit = await ai.brandKit(onboarding, cached.profile);
    kits.set(cat[0], cached);
    const profile = cached.profile;
    const brandKit = cached.brandKit as Awaited<ReturnType<typeof ai.brandKit>>;
    const id = randomUUID();
    await createUser({ id, createdAt: new Date().toISOString(), plan: "growth", credits: 500, renewsOn: "2099-01-01", onboarding, profile, brandKit, chosenName: onboarding.businessName, calendar: null, checklist: {}, ledger: [] });
    fullIds.push(id);
  }
  log("seedFull", { businesses: FULL, ms: ms(t0) });

  // ---------------- 2. City Scout + fan-out ----------------
  console.log("\n2) 05:59 clock tick -> City Scout for every city, fan-out of wake-ups...");
  const today = new Date();
  const at = (h: number, m = 0) => new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, m);
  t0 = performance.now();
  const tick1 = await clockTick("loadtest", at(5, 59));
  log("clockTickScouts", { ms: ms(t0), ...tick1 });
  const scoutWorker = new Worker({ pools: { ai: 1 }, clock: false, types: ["scout_city"], log: () => undefined });
  t0 = performance.now();
  const scouts = await scoutWorker.drain();
  const scoutMs = ms(t0);
  const countWake = async () => Number((await rows<{ n: string }>(sql`SELECT count(*) AS n FROM jobs WHERE type = 'wake_business' AND state = 'queued'`))[0].n);
  const wakeQueued = await countWake();
  const sig = await rows<{ n: string }>(sql`SELECT count(*) AS n FROM city_signals`);
  log("scout", { cities: scouts, ms: scoutMs, msPerCity: Math.round(scoutMs / Math.max(1, scouts)), citySignals: Number(sig[0].n), wakeJobsFannedOut: wakeQueued });

  // Worst case: an urgent city-wide signal in EVERY city at once (e.g. a festival 5 days out)
  // wakes every business. Today's real calendar may have none, so simulate it.
  const { fanOutWake } = await import("@/agent/city-scout");
  t0 = performance.now();
  for (const c of perCity) await fanOutWake(c.city_key, ["food", "fashion", "beauty", "general"], "worst-case", ["simulated urgent signal"]);
  log("fanOutWorstCase", { ms: ms(t0), wakeJobsQueued: await countWake() });

  // Second scan of the same day: nothing new, nobody is woken.
  t0 = performance.now();
  const { scoutCity } = await import("@/agent/city-scout");
  const rescan = await scoutCity(perCity[0].city_key);
  log("rescanSameDay", { ms: ms(t0), newKeys: rescan.newKeys, woke: rescan.woke });

  // ---------------- 3. Watchman wake-ups (sample) ----------------
  console.log(`\n3) Running ${WAKE_SAMPLE} of the wake_business jobs (Watchman check per business)...`);
  const wakeWorker = new Worker({ pools: { ai: 1 }, clock: false, types: ["wake_business"], log: () => undefined });
  t0 = performance.now();
  const woke = await wakeWorker.drain(WAKE_SAMPLE);
  const wakeMs = ms(t0);
  log("wake", { jobs: woke, ms: wakeMs, msPerJob: Math.round((wakeMs / Math.max(1, woke)) * 10) / 10, jobsPerMin: Math.round((woke / wakeMs) * 60_000) });

  // ---------------- 4. Daily routines ----------------
  console.log("\n4) 11:00 clock tick -> daily routines for every business whose slot passed...");
  await rows(sql`UPDATE leases SET state = '{}'::jsonb WHERE name = 'clock' RETURNING name`);
  t0 = performance.now();
  const tick2 = await clockTick("loadtest", at(11, 0));
  log("clockTickRoutines", { ms: ms(t0), routinesEnqueued: tick2?.routines });

  // Full routine for the full businesses (bump them to the front).
  await rows(sql`UPDATE jobs SET priority = 10 WHERE type = 'daily_routine' AND business_id IN (${sql.join(fullIds.map((x) => sql`${x}`), sql`, `)}) RETURNING id`);
  const routineWorker = new Worker({ pools: { ai: 1 }, clock: false, types: ["daily_routine"], log: () => undefined });
  t0 = performance.now();
  const routines = await routineWorker.drain(FULL);
  const routineMs = ms(t0);
  log("dailyRoutine", { jobs: routines, ms: routineMs, msPerJob: Math.round(routineMs / Math.max(1, routines)), jobsPerMin: Math.round((routines / routineMs) * 60_000), failed: routineWorker.jobsFailed });

  // ---------------- 5. raw queue throughput ----------------
  console.log(`\n5) Raw queue: claim + complete ${NOOP} jobs with a no-op handler (queue holds ~${(N + FULL).toLocaleString("en-IN")} jobs)...`);
  t0 = performance.now();
  let noop = 0;
  for (; noop < NOOP; noop++) {
    const j = await claim("ai", "noop", 60, ["daily_routine"]);
    if (!j) break;
    await complete(j.id, null, "skipped");
  }
  const noopMs = ms(t0);
  log("queueNoop", { jobs: noop, ms: noopMs, jobsPerMin: Math.round((noop / noopMs) * 60_000) });

  // ---------------- 6. hot queries ----------------
  console.log("\n6) Hot query latency...");
  const sample = fullIds.slice(0, 50);
  await timeIt("getFeed (live feed poll, row-level)", 200, (i) => getFeed(sample[i % sample.length]));
  await timeIt("countTasks (pending badge)", 200, (i) => countTasks(sample[i % sample.length]));
  await timeIt("getAutopilot (full state, compat)", 100, (i) => getAutopilot(sample[i % sample.length]));
  await timeIt("updateAutopilot + 1 feed line (compat diff write)", 100, (i) =>
    updateAutopilot(sample[i % sample.length], (s) => logActivity(s, { kind: "system", status: "done", title: "load test line" })),
  );
  await timeIt("enqueue (with idempotency key)", 200, (i) => enqueue({ type: "publish", businessId: sample[i % sample.length], idempotencyKey: `lt-pub-${i}` }));
  await timeIt("claim + complete (queue ~1 lakh rows)", 200, async () => {
    const j = await claim("ai", "probe", 60, ["daily_routine"]);
    if (j) await complete(j.id, null, "skipped");
  });
  await timeIt("fan-out INSERT…SELECT, biggest city", 3, async (i) => {
    await fanOutWake(perCity[0].city_key, ["food", "fashion", "beauty", "general"], `probe-${i}`, ["probe"]);
  });
  await timeIt("clock tick (no work due)", 20, () => clockTick("loadtest", at(11, 0)));

  const explain = async (q: ReturnType<typeof sql>) => (await rows<{ "QUERY PLAN": string }>(sql`EXPLAIN ${q}`)).map((r) => r["QUERY PLAN"]).join("\n");
  results.plans = {
    feed: await explain(sql`SELECT data FROM activity WHERE business_id = ${sample[0]} ORDER BY ord, at DESC LIMIT 60`),
    pending: await explain(sql`SELECT count(*) FROM tasks WHERE business_id = ${sample[0]} AND status = 'pending'`),
    claim: await explain(sql`SELECT j.id FROM jobs j WHERE j.state = 'queued' AND j.pool = 'ai' AND j.run_at <= now()
      AND (j.business_id IS NULL OR NOT EXISTS (SELECT 1 FROM jobs r WHERE r.business_id = j.business_id AND r.state = 'running'))
      ORDER BY j.priority DESC, j.run_at LIMIT 1 FOR UPDATE SKIP LOCKED`),
    fanOut: await explain(sql`SELECT b.id FROM businesses b WHERE b.city_key = ${perCity[0].city_key} AND b.status = 'active' AND b.category_kind IN ('food','fashion')`),
  };

  // ---------------- 7. sizes ----------------
  await rows(sql`ANALYZE`);
  const tables = await rows<{ t: string; bytes: string; rows: string }>(sql`
    SELECT c.relname AS t, pg_total_relation_size(c.oid) AS bytes, c.reltuples::bigint AS rows
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') ORDER BY pg_total_relation_size(c.oid) DESC LIMIT 15`);
  const idList = sql.join(fullIds.map((x) => sql`${x}`), sql`, `);
  const perBizTables = ["activity", "tasks", "campaigns", "posts", "media", "connections", "ads", "contacts", "messages", "broadcasts", "insights", "reports", "google_profiles", "autopilot_settings"];
  let fullBytes = 0;
  for (const tb of perBizTables) {
    const r = await rows<{ b: string | null }>(sql`SELECT sum(pg_column_size(x.*)) AS b FROM ${sql.raw(tb)} x WHERE x.business_id IN (${idList})`);
    fullBytes += Number(r[0].b ?? 0);
  }
  const bizRow = await rows<{ b: string }>(sql`SELECT avg(pg_column_size(b.*)) AS b FROM businesses b WHERE id IN (${idList})`);
  const finalSize = await dbSize();
  log("size", {
    dbMB: mb(finalSize),
    tables: tables.map((x) => ({ table: x.t, MB: mb(Number(x.bytes)), rows: Number(x.rows) })),
    fullBusinessDataKB_afterOneDay: Math.round((fullBytes / FULL + Number(bizRow[0].b)) / 102.4) / 10,
  });

  // ---------------- 8. cost model ----------------
  const bizPerCityAt10L = 1_000_000 / 4_000;
  const perDay = {
    dailyRoutine: JOB_COST_PAISE.daily_routine,
    inboundReplies: 5 * JOB_COST_PAISE.inbound,
    cityScoutShare: JOB_COST_PAISE.scout_city / bizPerCityAt10L,
    ownerClicks: 1 * JOB_COST_PAISE.owner_action,
  };
  const perMonthPaise = Object.values(perDay).reduce((a, b) => a + b, 0) * 30;
  log("aiCostPerBusinessPerMonth", { assumptions: perDay, inr: Math.round(perMonthPaise) / 100, oldDesignScoutPerBusinessInr: Math.round(JOB_COST_PAISE.scout_city * 30) / 100 });
  log("queueStats", await queueStats());
  results.timings = timings;
  results.localDay = localISODate(new Date());

  writeFileSync(path.join(process.cwd(), "docs", "loadtest-results.json"), JSON.stringify(results, null, 2));
  console.log("\nWrote docs/loadtest-results.json");
  await closeDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
