// Tiny deterministic "randomness" so the simulation is repeatable in tests and demos.

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A number in [0, 1) derived from the seed. */
export function unit(seed: string): number {
  return hash(seed) / 4294967296;
}

export function pick<T>(items: readonly T[], seed: string): T {
  return items[hash(seed) % items.length];
}
