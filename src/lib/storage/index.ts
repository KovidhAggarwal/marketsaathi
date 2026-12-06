import { createReadStream, promises as fs } from "fs";
import { Readable } from "stream";
import { createHash, createHmac } from "crypto";
import { ensureUserDir, mediaPath } from "../media/storage";

/**
 * STORAGE SEAM for uploads and rendered media. Files are addressed by (businessId, fileName).
 * sharp/ffmpeg need real files, so every driver keeps a LOCAL WORKING COPY under the uploads
 * folder (src/lib/media/storage.ts):
 *   fetchToLocal() before reading an object with sharp/ffmpeg, commit() after writing one.
 * Drivers:
 *   local (default)  the working copy IS the store (data/uploads/<businessId>/<file>)
 *   s3               any S3-compatible bucket (AWS S3, Cloudflare R2, MinIO, Backblaze B2) via
 *                    STORAGE_DRIVER=s3 + S3_BUCKET, S3_ENDPOINT, S3_REGION, S3_ACCESS_KEY_ID,
 *                    S3_SECRET_ACCESS_KEY. Signed with AWS SigV4 using fetch; no SDK dependency.
 */
export interface Storage {
  readonly driver: "local" | "s3";
  /** Absolute path of the local working copy (may not exist yet). */
  localPath(businessId: string, fileName: string): string;
  /** Make sure the working copy exists locally (downloads from the bucket if needed). */
  fetchToLocal(businessId: string, fileName: string): Promise<string>;
  /** Store the local working copy durably (uploads it to the bucket). */
  commit(businessId: string, fileName: string, contentType?: string): Promise<void>;
  /** Bytes for serving, optionally a byte range (inclusive). */
  open(businessId: string, fileName: string, range?: { start: number; end: number }): Promise<{ stream: ReadableStream; size: number }>;
  size(businessId: string, fileName: string): Promise<number>;
  remove(businessId: string, fileName: string): Promise<void>;
}

class LocalDiskStorage implements Storage {
  readonly driver: "local" | "s3" = "local";
  localPath(businessId: string, fileName: string) {
    return mediaPath(businessId, fileName);
  }
  async fetchToLocal(businessId: string, fileName: string) {
    await ensureUserDir(businessId);
    return this.localPath(businessId, fileName);
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async commit(_businessId: string, _fileName: string, _contentType?: string) {}
  async size(businessId: string, fileName: string) {
    return (await fs.stat(this.localPath(businessId, fileName))).size;
  }
  async open(businessId: string, fileName: string, range?: { start: number; end: number }) {
    const file = this.localPath(businessId, fileName);
    const size = (await fs.stat(file)).size;
    const stream = Readable.toWeb(createReadStream(file, range)) as ReadableStream;
    return { stream, size };
  }
  async remove(businessId: string, fileName: string) {
    await fs.rm(this.localPath(businessId, fileName), { force: true });
  }
}

// ---------------- S3-compatible (untested against a real bucket: no account yet) ----------------

const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
const hmac = (key: Buffer | string, data: string) => createHmac("sha256", key).update(data).digest();

class S3Storage extends LocalDiskStorage {
  override readonly driver = "s3" as const;
  constructor(
    private cfg: { bucket: string; endpoint: string; region: string; accessKeyId: string; secretAccessKey: string; prefix: string },
  ) {
    super();
  }

  private key(businessId: string, fileName: string) {
    this.localPath(businessId, fileName); // validates both parts (no path traversal)
    return `${this.cfg.prefix}${businessId}/${fileName}`;
  }

  /** Path-style URL: <endpoint>/<bucket>/<key>, signed with SigV4 (works for S3, R2, MinIO). */
  private async request(method: "GET" | "PUT" | "DELETE" | "HEAD", key: string, body?: Buffer, headers: Record<string, string> = {}) {
    const url = new URL(`${this.cfg.endpoint.replace(/\/$/, "")}/${this.cfg.bucket}/${key.split("/").map(encodeURIComponent).join("/")}`);
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const day = amzDate.slice(0, 8);
    const payloadHash = body ? sha256(body) : sha256("");
    const h: Record<string, string> = { ...headers, host: url.host, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate };
    const names = Object.keys(h).map((k) => k.toLowerCase()).sort();
    const lower = Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), v.trim()]));
    const canonical = [method, url.pathname, "", names.map((n) => `${n}:${lower[n]}\n`).join(""), names.join(";"), payloadHash].join("\n");
    const scope = `${day}/${this.cfg.region}/s3/aws4_request`;
    const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonical)].join("\n");
    const kSigning = hmac(hmac(hmac(hmac(`AWS4${this.cfg.secretAccessKey}`, day), this.cfg.region), "s3"), "aws4_request");
    const signature = createHmac("sha256", kSigning).update(toSign).digest("hex");
    h.authorization = `AWS4-HMAC-SHA256 Credential=${this.cfg.accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}`;
    delete h.host;
    const res = await fetch(url, { method, headers: h, body: body ? new Uint8Array(body) : undefined });
    if (!res.ok && !(method === "DELETE" && res.status === 404)) throw new Error(`Storage ${method} ${key} failed: ${res.status}`);
    return res;
  }

  override async fetchToLocal(businessId: string, fileName: string) {
    const file = await super.fetchToLocal(businessId, fileName);
    try {
      await fs.access(file);
    } catch {
      const res = await this.request("GET", this.key(businessId, fileName));
      await fs.writeFile(file, Buffer.from(await res.arrayBuffer()));
    }
    return file;
  }
  override async commit(businessId: string, fileName: string, contentType = "application/octet-stream") {
    const data = await fs.readFile(this.localPath(businessId, fileName));
    await this.request("PUT", this.key(businessId, fileName), data, { "content-type": contentType });
  }
  override async size(businessId: string, fileName: string) {
    const res = await this.request("HEAD", this.key(businessId, fileName));
    return Number(res.headers.get("content-length") ?? 0);
  }
  override async open(businessId: string, fileName: string, range?: { start: number; end: number }) {
    // Serve from the bucket (production should put a CDN in front and redirect instead).
    const size = await this.size(businessId, fileName);
    const res = await this.request("GET", this.key(businessId, fileName), undefined, range ? { range: `bytes=${range.start}-${range.end}` } : {});
    return { stream: res.body as ReadableStream, size };
  }
  override async remove(businessId: string, fileName: string) {
    await super.remove(businessId, fileName);
    await this.request("DELETE", this.key(businessId, fileName));
  }
}

let cached: { sig: string; s: Storage } | undefined;

export function storage(): Storage {
  const driver = process.env.STORAGE_DRIVER === "s3" ? "s3" : "local";
  const sig = `${driver}:${process.env.S3_BUCKET ?? ""}:${process.env.S3_ENDPOINT ?? ""}`;
  if (cached?.sig === sig) return cached.s;
  let s: Storage;
  if (driver === "s3") {
    const need = (k: string) => {
      const v = process.env[k];
      if (!v) throw new Error(`STORAGE_DRIVER=s3 needs ${k}`);
      return v;
    };
    s = new S3Storage({
      bucket: need("S3_BUCKET"),
      endpoint: need("S3_ENDPOINT"),
      region: process.env.S3_REGION ?? "auto",
      accessKeyId: need("S3_ACCESS_KEY_ID"),
      secretAccessKey: need("S3_SECRET_ACCESS_KEY"),
      prefix: process.env.S3_PREFIX ?? "media/",
    });
  } else {
    s = new LocalDiskStorage();
  }
  cached = { sig, s };
  return s;
}
