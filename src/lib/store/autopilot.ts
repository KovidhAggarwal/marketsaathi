import { readDB, transact } from "../db";
import { hydrateAutopilotState, type AutopilotState } from "../types/autopilot";

/** Read-only snapshot of a user's autopilot state. */
export async function getAutopilot(userId: string): Promise<AutopilotState> {
  const db = await readDB();
  return hydrateAutopilotState(db.autopilot?.[userId]);
}

/**
 * Atomic read-modify-write of a user's autopilot state.
 * RULE: mutate only your module's slice, plus core via the helpers in ./core.ts.
 */
export function updateAutopilot<T>(
  userId: string,
  fn: (state: AutopilotState) => T | Promise<T>,
): Promise<T> {
  return transact(async (db) => {
    db.autopilot ??= {};
    const state = hydrateAutopilotState(db.autopilot[userId]);
    const result = await fn(state);
    db.autopilot[userId] = state;
    return result;
  });
}
