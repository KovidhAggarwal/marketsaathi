"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/actions";
import { getUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";
import { updateAutopilot } from "@/lib/store/autopilot";
import { agentNow, logActivity } from "@/lib/store/core";
import type { ConnectionKey } from "@/lib/types/publishing";
import { CONNECTIONS, demoHandle } from "@/connectors";

async function userOrThrow() {
  const user = await getUser(await currentUserId());
  if (!user) throw new Error("Please start onboarding first.");
  return user;
}

function info(key: ConnectionKey) {
  const i = CONNECTIONS.find((c) => c.key === key);
  if (!i) throw new Error("Unknown connection.");
  return i;
}

export async function connectSimulated(key: ConnectionKey): Promise<ActionResult> {
  try {
    const user = await userOrThrow();
    const i = info(key);
    const handle = demoHandle(user.chosenName ?? user.onboarding.businessName, key);
    await updateAutopilot(user.id, (s) => {
      const now = agentNow(s).toISOString();
      const list = s.publishing.connections;
      const existing = list.find((c) => c.key === key);
      const conn = { key, status: "connected" as const, handle, connectedAt: now, simulated: true };
      if (existing) Object.assign(existing, conn);
      else list.push(conn);
      logActivity(s, {
        kind: "system",
        status: "done",
        title: `Connected ${i.label} (simulated) as ${handle}`,
        detail: "Practice mode: nothing is really posted or spent until the platform approves MarketSaathi.",
        href: "/connections",
      });
    });
    revalidatePath("/connections");
    return { ok: true, message: `${i.label} connected (simulated).` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not connect." };
  }
}

export async function disconnect(key: ConnectionKey): Promise<ActionResult> {
  try {
    const user = await userOrThrow();
    const i = info(key);
    await updateAutopilot(user.id, (s) => {
      const c = s.publishing.connections.find((x) => x.key === key);
      if (!c) return;
      c.status = "disconnected";
      logActivity(s, { kind: "system", status: "done", title: `Disconnected ${i.label}`, href: "/connections" });
    });
    revalidatePath("/connections");
    return { ok: true, message: `${i.label} disconnected.` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not disconnect." };
  }
}
