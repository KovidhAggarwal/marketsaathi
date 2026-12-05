import { transact, type User } from "./db";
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

  await transact((db) => {
    const user = db.users[userId];
    if (!user) throw new Error("User not found");
    if (user.credits < cost) throw new NotEnoughCreditsError(cost, user.credits);
    if (cost > 0) {
      user.credits -= cost;
      user.ledger.unshift(entry(action, -cost, note));
    }
  });

  try {
    return await work();
  } catch (err) {
    if (cost > 0) {
      await transact((db) => {
        const user = db.users[userId];
        if (!user) return;
        user.credits += cost;
        user.ledger.unshift(entry(action, cost, `Refund: ${note} failed`));
      });
    }
    throw err;
  }
}

export async function addCredits(userId: string, credits: number, note: string) {
  await transact((db) => {
    const user = db.users[userId];
    if (!user) throw new Error("User not found");
    user.credits += credits;
    user.ledger.unshift(entry("topUp", credits, note));
  });
}

function entry(action: string, credits: number, note: string): User["ledger"][number] {
  return { at: new Date().toISOString(), action, credits, note };
}
