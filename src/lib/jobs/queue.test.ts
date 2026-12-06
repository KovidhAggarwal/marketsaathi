import { beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { rows } from "@/lib/db";
import { backoffMs, claim, complete, enqueue, fail, getJob, queueStats, reapExpired } from "./queue";
import { Worker } from "@/agent/worker";
import { getAutopilot } from "@/lib/store/autopilot";

describe("job queue", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("idempotency keys make a second enqueue a no-op", async () => {
    const u = await createDemoUser();
    const a = await enqueue({ type: "wake_business", businessId: u.id, idempotencyKey: "k1" });
    const b = await enqueue({ type: "wake_business", businessId: u.id, idempotencyKey: "k1" });
    expect(a).toBeTypeOf("number");
    expect(b).toBeNull();
  });

  it("runs at most one job per business at a time, and priority first", async () => {
    const u1 = await createDemoUser();
    const u2 = await createDemoUser();
    await enqueue({ type: "wake_business", businessId: u1.id });
    await enqueue({ type: "daily_routine", businessId: u1.id });
    await enqueue({ type: "run_now", businessId: u2.id, priority: 10 });
    const first = await claim("ai", "w1");
    expect(first!.businessId).toBe(u2.id); // priority
    const second = await claim("ai", "w2");
    expect(second!.businessId).toBe(u1.id);
    expect(await claim("ai", "w3")).toBeNull(); // u1's other job waits; u2 is busy too
    await complete(second!.id);
    const third = await claim("ai", "w3");
    expect(third!.businessId).toBe(u1.id);
  });

  it("retries with backoff, then dead-letters", async () => {
    const id = (await enqueue({ type: "scout_city", cityKey: "ludhiana", maxAttempts: 2 }))!;
    let j = (await claim("ai", "w"))!;
    expect(await fail(j, "boom")).toBe("retry");
    j = (await getJob(id))!;
    expect(j.state).toBe("queued");
    expect(new Date(j.runAt).getTime()).toBeGreaterThan(Date.now() + 10_000);
    await rows(sql`UPDATE jobs SET run_at = now() WHERE id = ${id} RETURNING id`);
    j = (await claim("ai", "w"))!;
    expect(await fail(j, "boom again")).toBe("dead");
    expect((await getJob(id))!.state).toBe("dead");
    expect(backoffMs(1)).toBeLessThan(backoffMs(3));
  });

  it("re-queues jobs whose worker vanished", async () => {
    const id = (await enqueue({ type: "scout_city", cityKey: "pune" }))!;
    await claim("ai", "dead-worker", 1);
    await rows(sql`UPDATE jobs SET locked_until = now() - interval '1 second' WHERE id = ${id} RETURNING id`);
    expect(await reapExpired()).toBe(1);
    expect((await getJob(id))!.state).toBe("queued");
  });

  it("an inbound webhook message is queued once and answered by the CRM", async () => {
    const u = await createDemoUser();
    const message = { channel: "whatsapp", externalId: "wamid.1", text: "Gift box ka price kya hai?", name: "Ritu" };
    const key = `inbound:${u.id}:wamid.1`;
    expect(await enqueue({ type: "inbound", businessId: u.id, payload: message, idempotencyKey: key })).toBeTypeOf("number");
    expect(await enqueue({ type: "inbound", businessId: u.id, payload: message, idempotencyKey: key })).toBeNull();
    const w = new Worker({ pools: { ai: 1 }, clock: false, log: () => undefined });
    expect(await w.drain()).toBe(1);
    expect(await queueStats()).toMatchObject({ done: 1 });
    const s = await getAutopilot(u.id);
    expect(s.crm.seenMessageIds).toContain("wamid.1");
  });

  it("a worker drains jobs through handlers and records failures", async () => {
    const u = await createDemoUser();
    const seen: string[] = [];
    const w = new Worker({
      pools: { ai: 1, publish: 1 },
      clock: false,
      log: () => undefined,
      handlers: {
        wake_business: async (j) => {
          seen.push(j.businessId!);
          return { result: "ok" };
        },
        publish: async () => {
          throw new Error("meta is down");
        },
      },
    });
    await enqueue({ type: "wake_business", businessId: u.id });
    await enqueue({ type: "publish", businessId: u.id, maxAttempts: 1 });
    expect(await w.drain()).toBe(2);
    expect(seen).toEqual([u.id]);
    expect(await queueStats()).toMatchObject({ done: 1, dead: 1 });
  });
});
