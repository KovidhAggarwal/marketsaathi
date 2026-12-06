import { beforeEach, describe, expect, it } from "vitest";
import { writeFileSync } from "fs";
import path from "path";
import { getTableColumns, getTableName, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { createTask, logActivity } from "@/lib/store/core";
import { countTasks, listActivity, appendActivity, getContact } from "@/lib/store/queries";
import { assignOrds } from "@/lib/store/collections";
import { changeCredits, getUser, mutateUser, normaliseCity, rows } from "@/lib/db";
import * as schema from "./schema";
import { importLegacyJson } from "./import-json";

describe("schema", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("Drizzle schema matches the migrated tables column for column", async () => {
    const dbCols = await rows<{ table_name: string; column_name: string }>(sql`
      SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'`);
    const have = new Map<string, Set<string>>();
    for (const r of dbCols) {
      if (!have.has(r.table_name)) have.set(r.table_name, new Set());
      have.get(r.table_name)!.add(r.column_name);
    }
    for (const value of Object.values(schema)) {
      if (!value || typeof value !== "object" || !(Symbol.for("drizzle:IsDrizzleTable") in value)) continue;
      const table = value as PgTable;
      const name = getTableName(table);
      const cols = Object.values(getTableColumns(table)).map((c) => c.name).sort();
      expect([...(have.get(name) ?? [])].sort(), name).toEqual(cols);
    }
  });

  it("normalises city names into one key", () => {
    expect(normaliseCity("  New   Delhi ")).toBe("new delhi");
    expect(normaliseCity("Ludhiana,")).toBe("ludhiana");
  });
});

describe("autopilot compatibility layer", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("round-trips the state and writes only the rows that changed", async () => {
    const user = await createDemoUser();
    await updateAutopilot(user.id, (s) => {
      for (let i = 0; i < 20; i++) logActivity(s, { kind: "system", status: "done", title: `line ${i}` });
      createTask(s, { type: "choose_campaign", title: "Pick one", description: "x", payload: {} });
      s.crm.contacts.push({ id: "c1", name: "Asha", stage: "lead", tags: [], source: "dm", createdAt: new Date().toISOString(), totalOrders: 0, totalSpentInr: 0, messages: [
        { id: "m1", at: new Date().toISOString(), from: "customer", channel: "whatsapp", text: "price?" },
      ] });
      s.intel.watch.checks = 3;
    });
    let s = await getAutopilot(user.id);
    expect(s.core.activity[0].title).toBe("Pick one: waiting for your approval");
    expect(s.core.activity.map((a) => a.title).slice(1, 3)).toEqual(["line 19", "line 18"]);
    expect(s.crm.contacts[0].messages[0].text).toBe("price?");
    expect(s.intel.watch.checks).toBe(3);

    const stamp = async () =>
      new Map((await rows<{ id: string; u: string }>(sql`SELECT id, updated_at::text AS u FROM tasks UNION ALL SELECT id, updated_at::text FROM contacts`)).map((r) => [r.id, r.u]));
    const before = await stamp();
    const actBefore = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM activity`);

    // One new line on top + a message on the contact: only those rows change.
    await new Promise((r) => setTimeout(r, 5));
    await updateAutopilot(user.id, (st) => {
      logActivity(st, { kind: "crm", status: "done", title: "new on top" });
      st.crm.contacts[0].messages.push({ id: "m2", at: new Date().toISOString(), from: "agent", channel: "whatsapp", text: "₹299" });
    });
    const after = await stamp();
    expect(after).toEqual(before); // tasks and contact rows untouched
    expect((await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM activity`))[0].n).toBe(actBefore[0].n + 1);

    s = await getAutopilot(user.id);
    expect(s.core.activity[0].title).toBe("new on top");
    expect(s.crm.contacts[0].messages.map((m) => m.id)).toEqual(["m1", "m2"]);
    expect((await getContact(user.id, "c1"))!.messages).toHaveLength(2);
  });

  it("row-level reads agree with the compat state, and appended lines show on top", async () => {
    const user = await createDemoUser();
    await updateAutopilot(user.id, (s) => {
      logActivity(s, { kind: "system", status: "done", title: "a" });
      createTask(s, { type: "approve_post", title: "Post", description: "x", payload: {} });
    });
    await appendActivity(user.id, { at: new Date().toISOString(), kind: "research", status: "done", title: "from a webhook" });
    const feed = await listActivity(user.id, 10);
    const s = await getAutopilot(user.id);
    expect(feed.map((a) => a.id)).toEqual(s.core.activity.map((a) => a.id));
    expect(feed[0].title).toBe("from a webhook");
    expect(await countTasks(user.id)).toBe(1);
  });

  it("keeps old feed rows in the table when the in-memory list is trimmed", async () => {
    const user = await createDemoUser();
    await updateAutopilot(user.id, (s) => {
      for (let i = 0; i < 10; i++) logActivity(s, { kind: "system", status: "done", title: `${i}` });
    });
    await updateAutopilot(user.id, (s) => {
      s.core.activity.length = 3;
    });
    const n = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM activity WHERE business_id = ${user.id}`);
    expect(n[0].n).toBe(10); // append-only
  });

  it("serialises concurrent updates to one business (no lost writes)", async () => {
    const user = await createDemoUser();
    await Promise.all(
      Array.from({ length: 10 }, () =>
        updateAutopilot(user.id, async (s) => {
          const v = s.intel.watch.checks;
          await new Promise((r) => setTimeout(r, 2));
          s.intel.watch.checks = v + 1;
        }),
      ),
    );
    expect((await getAutopilot(user.id)).intel.watch.checks).toBe(10);
  });

  it("assignOrds reuses known ords and only renumbers when the order changed", () => {
    const items = (ids: string[]) => ids.map((id) => ({ id, data: {}, cols: {} }));
    const known = new Map([["b", 0], ["c", 1]]);
    expect([...assignOrds(items(["a", "b", "c", "d"]), known).values()]).toEqual([-1, 0, 1, 2]);
    expect([...assignOrds(items(["b", "x", "c"]), known).values()]).toEqual([0, 0.5, 1]);
    expect([...assignOrds(items(["c", "b"]), known).values()]).toEqual([0, 1]); // re-sorted: renumber
  });
});

describe("businesses and credits", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("spends credits atomically and refuses to go below zero", async () => {
    const user = await createDemoUser();
    const results = await Promise.all(Array.from({ length: 8 }, () => changeCredits(user.id, -100, { action: "x", note: "y" })));
    expect(results.filter((r) => r.ok)).toHaveLength(5); // 500 credits
    const u = (await getUser(user.id))!;
    expect(u.credits).toBe(0);
    expect(u.ledger.filter((l) => l.action === "x")).toHaveLength(5);
  });

  it("mutateUser writes only when something changed", async () => {
    const user = await createDemoUser();
    await mutateUser(user.id, (u) => {
      u.chosenName ??= "nope";
      u.checklist.instagram = true;
    });
    const u = (await getUser(user.id))!;
    expect(u.chosenName).toBe(user.chosenName);
    expect(u.checklist.instagram).toBe(true);
  });
});

describe("JSON importer", () => {
  it("imports users, playbooks and autopilot state once", async () => {
    const dir = useTempDb();
    const id = "11111111-2222-3333-4444-555555555555";
    const file = path.join(dir, "old.json");
    writeFileSync(
      file,
      JSON.stringify({
        users: {
          [id]: {
            id, createdAt: "2026-11-01T00:00:00.000Z", plan: "free", credits: 40, renewsOn: "2026-12-01",
            onboarding: { ownerName: "Ravi", businessName: "Ravi Sweets", product: "Mithai", category: "Sweets", city: "Amritsar", targetCustomer: "", priceRange: "", monthlyBudget: "", language: "", story: "" },
            profile: null, brandKit: null, chosenName: "Ravi Sweets", calendar: null, checklist: {},
            ledger: [{ at: "2026-11-02T00:00:00.000Z", action: "brandKit", credits: -10, note: "kit" }, { at: "2026-11-01T00:00:00.000Z", action: "signup", credits: 50, note: "free" }],
          },
        },
        playbooks: { sweets: { category: "sweets", brands: [] } },
        autopilot: { [id]: { core: { activity: [{ id: "e1", at: "2026-11-02T10:00:00.000Z", kind: "system", status: "done", title: "hello" }], clockOffsetDays: 2 } } },
      }),
    );
    const r = await importLegacyJson(file);
    expect(r).toMatchObject({ users: 1, playbooks: 1, autopilot: 1 });
    const u = (await getUser(id))!;
    expect(u.ledger.map((l) => l.action)).toEqual(["brandKit", "signup"]);
    const s = await getAutopilot(id);
    expect(s.core.activity[0].title).toBe("hello");
    expect(s.core.clockOffsetDays).toBe(2);
    expect((await importLegacyJson(file)).skippedUsers).toBe(1);
  });
});
