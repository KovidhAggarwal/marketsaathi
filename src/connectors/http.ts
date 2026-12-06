// Tiny fetch wrapper shared by the real (non-simulated) adapters. Never used in mock mode.

export const META_GRAPH_VERSION = process.env.META_GRAPH_VERSION ?? "v23.0";
export const GRAPH = `https://graph.facebook.com/${META_GRAPH_VERSION}`;

export class PlatformApiError extends Error {
  constructor(public platform: string, public status: number, body: string) {
    super(`${platform} API error ${status}: ${body.slice(0, 300)}`);
    this.name = "PlatformApiError";
  }
}

export async function callJson<T>(
  platform: string,
  url: string,
  opts: { method?: "GET" | "POST" | "PUT"; token: string; body?: Record<string, unknown>; bearer?: boolean },
): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  let finalUrl = url;
  // Meta accepts the token as a query param or bearer header; Google requires a bearer header.
  if (opts.bearer === false) {
    finalUrl += (url.includes("?") ? "&" : "?") + `access_token=${encodeURIComponent(opts.token)}`;
  } else {
    headers.Authorization = `Bearer ${opts.token}`;
  }
  const res = await fetch(finalUrl, {
    method: opts.method ?? (opts.body ? "POST" : "GET"),
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new PlatformApiError(platform, res.status, text);
  return (text ? JSON.parse(text) : {}) as T;
}
