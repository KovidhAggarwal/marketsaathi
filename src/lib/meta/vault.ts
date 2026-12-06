import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import { metaMode } from "./config";

// Token vault: AES-256-GCM. Tokens are only ever stored sealed ("v1:<iv>:<tag>:<ciphertext>", base64
// parts). Key: TOKEN_ENCRYPTION_KEY (32 bytes, base64). Locally in mock mode a random key is made once
// in data/.token-key so `npm run dev` needs no setup; tests use a per-process random key.

let cached: Buffer | null = null;

function loadKey(): Buffer {
  if (cached) return cached;
  const env = process.env.TOKEN_ENCRYPTION_KEY;
  if (env) {
    const k = Buffer.from(env, "base64");
    if (k.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY must be 32 bytes, base64-encoded.");
    return (cached = k);
  }
  if (metaMode() === "live") throw new Error("TOKEN_ENCRYPTION_KEY is required when META_MODE=live.");
  if (process.env.VITEST) return (cached = randomBytes(32));
  const file = path.join(process.cwd(), "data", ".token-key");
  if (existsSync(file)) return (cached = Buffer.from(readFileSync(file, "utf8").trim(), "base64"));
  mkdirSync(path.dirname(file), { recursive: true });
  const k = randomBytes(32);
  writeFileSync(file, k.toString("base64"), { mode: 0o600 });
  return (cached = k);
}

/** For tests: forget the cached key (e.g. after changing TOKEN_ENCRYPTION_KEY). */
export function resetVaultKey() {
  cached = null;
}

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", loadKey(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), enc.toString("base64")].join(":");
}

export function unseal(sealed: string): string {
  const [v, iv, tag, data] = sealed.split(":");
  if (v !== "v1" || !iv || !tag || data === undefined) throw new Error("Unknown token format.");
  const d = createDecipheriv("aes-256-gcm", loadKey(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
}

export function sealJson(value: unknown): string {
  return seal(JSON.stringify(value));
}

export function unsealJson<T>(sealed: string): T {
  return JSON.parse(unseal(sealed)) as T;
}
