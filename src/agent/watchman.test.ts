import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { localMoments, exampleSportsAndWeather } from "@/lib/watch/moments";
import { gatherSignals, upcoming } from "@/lib/watch";
import { watchOnce } from "./watchman";

const at = (iso: string) => new Date(iso + "T10:00:00");

describe("watchman signals", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("finds non-festival moments: wedding season, salary week, year-end sales", async () => {
    const user = await createDemoUser();
    const m = localMoments(user, at("2026-12-06"));
    const titles = m.map((d) => d.title);
    expect(titles).toContain("Wedding season is on in Ludhiana");
    expect(titles).toContain("Salary week is coming");
    expect(titles.some((t) => t.startsWith("Year-end sale season in 14 days"))).toBe(true);
    expect(m.find((d) => d.title === "Salary week is coming")!.when).toBe("2027-01-01");
  });

  it("knows local fairs for the city and calendar-rule days", async () => {
    const user = await createDemoUser();
    const march = localMoments(user, at("2027-03-05")).map((d) => d.title);
    expect(march.some((t) => t.startsWith("PAU Kisan Mela"))).toBe(true);
    expect(march.some((t) => t.startsWith("Board exam season"))).toBe(true);

    const june = localMoments(user, at("2027-06-10"));
    expect(june.find((d) => d.title.startsWith("Father's Day"))!.when).toBe("2027-06-20");

    const delhi = await createDemoUser({ city: "Pune" });
    expect(localMoments(delhi, at("2027-03-05")).some((d) => d.title.startsWith("PAU"))).toBe(false);
  });

  it("mock weather and matches are flagged as example data", async () => {
    const user = await createDemoUser();
    const ex = exampleSportsAndWeather(user, at("2026-12-06"));
    expect(ex.map((d) => d.source).sort()).toEqual(["sports", "weather"]);
    expect(ex.every((d) => d.simulated)).toBe(true);
  });

  it("gathers festivals + local moments + weather without touching the network in mock mode", async () => {
    const user = await createDemoUser();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const g = await gatherSignals(user, at("2026-12-06"), { mode: "mock", clockOffsetDays: 0 });
    expect(fetchSpy).not.toHaveBeenCalled();
    const sources = new Set(g.drafts.map((d) => d.source));
    for (const s of ["festival", "shopping", "local_event", "weather", "sports"]) expect(sources.has(s as never)).toBe(true);
    expect(g.searched).toBe(false);
    fetchSpy.mockRestore();
  });
});

describe("watchOnce", () => {
  beforeEach(() => {
    useTempDb();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(at("2026-12-06"));
  });
  afterEach(() => vi.useRealTimers());

  it("pings about urgent nearby moments once, and keeps a heartbeat", async () => {
    const user = await createDemoUser();
    const first = await watchOnce(user.id);
    expect(first.ok).toBe(true);
    expect(first.alerts.length).toBeGreaterThan(0);
    expect(first.alerts.length).toBeLessThanOrEqual(3);

    let s = await getAutopilot(user.id);
    expect(s.intel.watch.checks).toBe(1);
    expect(s.intel.watch.lastCheckAt).toBeTruthy();
    const pings = s.core.activity.filter((a) => a.title.startsWith("🌙 Watchman:"));
    expect(pings).toHaveLength(first.alerts.length);
    expect(pings[0].detail).toContain("WhatsApp");

    // Same moments again: no repeat pings (only new ones, if any were held back by the per-check limit).
    const second = await watchOnce(user.id);
    for (const a of second.alerts) expect(first.alerts).not.toContain(a);
    s = await getAutopilot(user.id);
    expect(s.intel.watch.checks).toBe(2);
    const keys = s.intel.watch.alertedKeys;
    expect(new Set(keys).size).toBe(keys.length);
    expect(upcoming(s.intel.insights, at("2026-12-06")).length).toBeGreaterThan(0);
  });

  it("manual check with nothing new says all quiet; paused does nothing", async () => {
    const user = await createDemoUser();
    for (let i = 0; i < 6; i++) await watchOnce(user.id); // drain all alerts
    const quiet = await watchOnce(user.id, { manual: true });
    expect(quiet.alerts).toEqual([]);
    expect((await getAutopilot(user.id)).core.activity[0].title).toBe("🌙 Watchman checked: all quiet");

    await updateAutopilot(user.id, (s) => {
      s.core.settings.paused = true;
    });
    const paused = await watchOnce(user.id);
    expect(paused.ok).toBe(false);
    expect((await getAutopilot(user.id)).intel.watch.checks).toBe(7);
  });
});

describe("plan for a watchman moment (mock ideas)", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("puts a campaign about the moment first", async () => {
    const { mockCampaignOptions } = await import("@/lib/intel/campaigns");
    const user = await createDemoUser();
    const opts = mockCampaignOptions(user, at("2026-12-06"), [], {
      ownerNote: "Build it around: Wedding season is on in Ludhiana. Offer bulk packs and shagun gift boxes.",
    });
    expect(opts).toHaveLength(3);
    expect(opts[0].name).toBe("Wedding season special");
    expect(opts[0].occasion).toBe("Wedding season");
    expect(opts[0].angle).toContain("shagun");
    expect(new Set(opts.map((o) => o.id)).size).toBe(3);
  });
});
