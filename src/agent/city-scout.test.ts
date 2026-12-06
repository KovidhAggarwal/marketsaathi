import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { rows } from "@/lib/db";
import { getAutopilot } from "@/lib/store/autopilot";
import { gatherSignals } from "@/lib/watch";
import { citySignalsFor, scoutCity } from "./city-scout";
import { clockTick } from "./clock";
import { watchOnce } from "./watchman";

const at = (iso: string, hh = 10) => new Date(`${iso}T${String(hh).padStart(2, "0")}:00:00`);

const jobs = (type: string) => rows<{ business_id: string | null; city_key: string | null }>(sql`SELECT business_id, city_key FROM jobs WHERE type = ${type}`);

describe("City Scout", () => {
  beforeEach(() => {
    useTempDb();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(at("2026-12-20")); // Christmas in 5 days: an urgent city-wide signal
  });
  afterEach(() => vi.useRealTimers());

  it("scans a city once and wakes only the businesses there", async () => {
    const a = await createDemoUser();
    const b = await createDemoUser({ category: "Clothing", product: "Phulkari dupattas" });
    const pune = await createDemoUser({ city: "Pune" });

    const first = await scoutCity("ludhiana");
    expect(first.signals).toBeGreaterThan(5);
    expect(first.newKeys).toBe(first.signals);
    const woken = (await jobs("wake_business")).map((j) => j.business_id).sort();
    expect(woken).toEqual([a.id, b.id].sort());
    expect(woken).not.toContain(pune.id);

    const again = await scoutCity("ludhiana");
    expect(again.newKeys).toBe(0);
    expect(again.woke).toBe(0);
  });

  it("per-business signals are a filter of the shared city signals, same as computing them directly", async () => {
    const u = await createDemoUser();
    await scoutCity("ludhiana");
    const shared = await citySignalsFor("ludhiana", "2026-12-20", "food");
    expect(shared.some((d) => d.kind === "*" && d.source === "festival")).toBe(true);
    expect(shared.every((d) => d.kind === "*" || d.kind === "food")).toBe(true);

    await watchOnce(u.id);
    const s = await getAutopilot(u.id);
    const direct = await gatherSignals(u, at("2026-12-20"), { mode: "mock", clockOffsetDays: 0 });
    expect(s.intel.insights.map((i) => i.key).sort()).toEqual([...new Set(direct.drafts.map((d) => d.key))].sort());

    // The watchman reused the scan instead of gathering again.
    const scans = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM city_scans`);
    expect(scans[0].n).toBe(1);
  });

  it("a business's first check scans its city if nobody has today", async () => {
    const u = await createDemoUser({ city: "Amritsar" });
    const r = await watchOnce(u.id);
    expect(r.ok).toBe(true);
    const scans = await rows<{ city_key: string }>(sql`SELECT city_key FROM city_scans`);
    expect(scans.map((x) => x.city_key)).toEqual(["amritsar"]);
  });
});

describe("scheduler clock", () => {
  beforeEach(() => {
    useTempDb();
    vi.useFakeTimers({ toFake: ["Date"] });
  });
  afterEach(() => vi.useRealTimers());

  it("turns the time of day into scout + daily jobs, once", async () => {
    vi.setSystemTime(at("2026-12-06", 3));
    const u = await createDemoUser();
    const late = await createDemoUser({ city: "Pune" });
    await rows(sql`UPDATE businesses SET daily_slot = 420 WHERE id = ${u.id} RETURNING id`);
    await rows(sql`UPDATE businesses SET daily_slot = 600 WHERE id = ${late.id} RETURNING id`);

    // 03:00: before any scout slot (04:00+) and any routine.
    expect(await clockTick("w1")).toMatchObject({ scouts: 0, routines: 0 });
    // Another worker can't take the clock while w1 holds it.
    expect(await clockTick("w2")).toBeNull();

    vi.setSystemTime(at("2026-12-06", 8));
    const r = await clockTick("w1");
    expect(r).toMatchObject({ scouts: 2, routines: 1 });
    expect((await jobs("daily_routine")).map((j) => j.business_id)).toEqual([u.id]);

    // Same minute again: idempotent.
    expect(await clockTick("w1")).toMatchObject({ scouts: 0, routines: 0 });

    vi.setSystemTime(at("2026-12-06", 11));
    expect(await clockTick("w1")).toMatchObject({ routines: 1 });
    expect((await jobs("daily_routine")).map((j) => j.business_id).sort()).toEqual([u.id, late.id].sort());
  });
});
