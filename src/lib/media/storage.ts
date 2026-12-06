import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";

// Where the owner's uploads and the agent's outputs live on disk.
// Default: data/uploads/<userId>/. Tests (MS_DB_PATH set by useTempDb) get a temp folder
// next to their throwaway database. MS_UPLOADS_DIR overrides both.

export function uploadsRoot(): string {
  if (process.env.MS_UPLOADS_DIR) return path.resolve(process.env.MS_UPLOADS_DIR);
  if (process.env.MS_DB_PATH) return path.join(path.dirname(path.resolve(process.env.MS_DB_PATH)), "uploads");
  return path.join(process.cwd(), "data", "uploads");
}

const SAFE_USER = /^[A-Za-z0-9-]{1,64}$/;
const SAFE_FILE = /^[A-Za-z0-9-]{1,64}\.[a-z0-9]{2,5}$/;

export function isSafeFileName(name: string) {
  return SAFE_FILE.test(name);
}

/** Folder for one user's media. Throws on anything that could escape the uploads root. */
export function userDir(userId: string): string {
  if (!SAFE_USER.test(userId)) throw new Error("Invalid user id");
  return path.join(uploadsRoot(), userId);
}

/** Absolute path of a stored file, with path-traversal protection. */
export function mediaPath(userId: string, fileName: string): string {
  if (!isSafeFileName(fileName)) throw new Error("Invalid file name");
  const dir = userDir(userId);
  const full = path.resolve(dir, fileName);
  if (path.dirname(full) !== path.resolve(dir)) throw new Error("Invalid file path");
  return full;
}

export async function ensureUserDir(userId: string) {
  const dir = userDir(userId);
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

/** A fresh id + stored file name with the given extension (no dot). */
export function newMediaFile(ext: string) {
  const id = randomUUID();
  return { id, fileName: `${id}.${ext.toLowerCase()}` };
}
