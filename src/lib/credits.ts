import { changeCredits, userExists } from "./db";
import { COSTS, type CostKey } from "./plans";

export class NotEnoughCreditsError extends Error {
  constructor(
    public needed: number,
    public available: number,
  ) {
    super(`This needs ${needed} credits, you have ${available}.`);
  }
}

/**
 * The gatekeeper for every paid AI action:
 * 1. reserve the credits first (so two clicks at once can't overspend),
 * 2. run the AI work,
 * 3. refund automatically if the AI work fails.
 */
export async function withCredits<T>(
  userId: string,
  action: CostKey,
  note: string,
  work: () => Promise<T>,
): Promise<T> {
  const cost = COSTS[action];

  if (cost > 0) {
    const r = await changeCredits(userId, -cost, { action, note });
    if (!r.ok) throw new NotEnoughCreditsError(cost, r.credits);
  } else if (!(await userExists(userId))) {
    throw new Error("User not found");
  }

  try {
    return await work();
  } catch (err) {
    if (cost > 0) await changeCredits(userId, cost, { action, note: `Refund: ${note} failed` }).catch(() => undefined);
    throw err;
  }
}

export async function addCredits(userId: string, credits: number, note: string) {
  await changeCredits(userId, credits, { action: "topUp", note });
}
