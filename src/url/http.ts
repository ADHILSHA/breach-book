/**
 * The only network code in Breach Book. Every request is GET, HEAD or OPTIONS,
 * except Supabase's storage list call, which is a read that the API happens to
 * take as POST. Nothing here sends a write, and response bodies are read only
 * where a check needs them (HTML, JavaScript, a storage list it only counts).
 */

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export const USER_AGENT = "breach-book (read-only check; https://github.com/ADHILSHA/breach-book)";
const TIMEOUT_MS = 15_000;

export interface Http {
  get(url: string, headers?: Record<string, string>): Promise<{ status: number; headers: Headers; url: string } | null>;
  getText(url: string, maxBytes: number): Promise<{ status: number; text: string; url: string } | null>;
  head(url: string, headers?: Record<string, string>): Promise<{ status: number; headers: Headers } | null>;
  options(url: string, headers: Record<string, string>): Promise<{ status: number; headers: Headers } | null>;
  /** Supabase storage list: a read that takes a JSON body. Returns only how many items came back. */
  countListed(url: string, headers: Record<string, string>, body: unknown): Promise<{ status: number; count: number } | null>;
  /** Firebase storage list: GET, returns only how many items came back. */
  countListedGet(url: string): Promise<{ status: number; count: number } | null>;
}

async function readCapped(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function discard(res: Response): Promise<void> {
  try {
    await res.body?.cancel();
  } catch {
    // already closed
  }
}

export function makeHttp(fetchImpl: FetchLike = fetch): Http {
  const base = (headers: Record<string, string> = {}) => ({ "user-agent": USER_AGENT, ...headers });
  const call = async (url: string, init: RequestInit): Promise<Response | null> => {
    try {
      return await fetchImpl(url, { ...init, redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      return null;
    }
  };
  return {
    async get(url, headers) {
      const res = await call(url, { method: "GET", headers: base(headers) });
      if (!res) return null;
      await discard(res);
      return { status: res.status, headers: res.headers, url: res.url || url };
    },
    async getText(url, maxBytes) {
      const res = await call(url, { method: "GET", headers: base() });
      if (!res) return null;
      return { status: res.status, text: await readCapped(res, maxBytes), url: res.url || url };
    },
    async head(url, headers) {
      const res = await call(url, { method: "HEAD", headers: base(headers) });
      if (!res) return null;
      await discard(res);
      return { status: res.status, headers: res.headers };
    },
    async options(url, headers) {
      const res = await call(url, { method: "OPTIONS", headers: base(headers) });
      if (!res) return null;
      await discard(res);
      return { status: res.status, headers: res.headers };
    },
    async countListed(url, headers, body) {
      const res = await call(url, { method: "POST", headers: base({ ...headers, "content-type": "application/json" }), body: JSON.stringify(body) });
      if (!res) return null;
      const text = await readCapped(res, 200_000);
      let count = 0;
      try {
        const parsed: unknown = JSON.parse(text);
        if (Array.isArray(parsed)) count = parsed.length;
      } catch {
        // not JSON: treat as nothing listed
      }
      return { status: res.status, count };
    },
    async countListedGet(url) {
      const res = await call(url, { method: "GET", headers: base() });
      if (!res) return null;
      const text = await readCapped(res, 200_000);
      let count = 0;
      try {
        const parsed = JSON.parse(text) as { items?: unknown[]; prefixes?: unknown[] };
        count = (parsed.items?.length ?? 0) + (parsed.prefixes?.length ?? 0);
      } catch {
        // not JSON
      }
      return { status: res.status, count };
    },
  };
}
