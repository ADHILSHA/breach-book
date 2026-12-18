import { describe, expect, it } from "vitest";
import { makeProject } from "../src/scan/files.js";
import { scanUrl, scriptUrls, supabaseFromBundle } from "../src/url/index.js";
import { main, parseArgs } from "../src/cli.js";

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (role: string) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ iss: "supabase", ref: "demo", role })}.${"s".repeat(43)}`;
const ANON = jwt("anon");
const SERVICE = jwt("service_role");
const APP = "https://demo-app.example.com";
const SUPA = "https://abcdefghijklmnopqrst.supabase.co";

interface Call {
  method: string;
  url: string;
  headers: Record<string, string>;
}

function fakeFetch(calls: Call[]) {
  return async (input: string, init: RequestInit = {}): Promise<Response> => {
    const method = (init.method ?? "GET").toUpperCase();
    const headers = Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
    calls.push({ method, url: input, headers });
    const u = new URL(input);
    if (u.origin === APP && u.pathname === "/" && method === "GET") {
      return new Response(
        `<html><script src="/_next/static/chunks/main.js"></script><script src="https://cdn.other.example.net/lib.js"></script></html>`,
        { status: 200 },
      );
    }
    if (u.origin === APP && u.pathname === "/_next/static/chunks/main.js") {
      return new Response(
        `const s=createClient("${SUPA}","${ANON}");const a=createClient("${SUPA}","${SERVICE}");` +
          `s.from("customers").select("*");s.storage.from("invoice-pdfs").upload(x);`,
        { status: 200 },
      );
    }
    if (u.origin === SUPA && u.pathname === "/rest/v1/customers") return new Response(null, { status: 200, headers: { "content-range": "*/42" } });
    if (u.origin === SUPA && u.pathname === "/rest/v1/invoices") return new Response(null, { status: 200, headers: { "content-range": "*/0" } });
    if (u.origin === SUPA && u.pathname.startsWith("/storage/v1/object/list/invoice-pdfs")) {
      return new Response(JSON.stringify([{ name: "private-scan-of-a-passport.pdf" }]), { status: 200 });
    }
    if (u.origin === APP && u.pathname.startsWith("/api/") && headers.origin) {
      return new Response(null, { status: 204, headers: { "access-control-allow-origin": headers.origin, "access-control-allow-credentials": "true" } });
    }
    return new Response(null, { status: 404 });
  };
}

const project = makeProject([
  { path: "supabase/migrations/1.sql", text: "create table public.invoices (id int);\ncreate table public.customers (id int);" },
  { path: "app/api/customers/route.ts", text: "export async function GET() {}" },
  { path: "app/api/items/[id]/route.ts", text: "export async function GET() {}" },
]);

describe("URL mode", () => {
  it("finds the deployed mistakes with read-only requests to the app and its own Supabase project", async () => {
    const calls: Call[] = [];
    const { findings } = await scanUrl(APP + "/", { fetch: fakeFetch(calls), project });
    expect(findings.map((f) => f.check).sort()).toEqual(["open-cors", "public-bucket", "secret-in-bundle", "supabase-open-table"]);

    // Only the app's origin and the Supabase project named in its own bundle.
    expect(new Set(calls.map((c) => new URL(c.url).origin))).toEqual(new Set([APP, SUPA]));
    // Never a write, and the database is only asked for counts.
    for (const c of calls) {
      expect(["GET", "HEAD", "OPTIONS", "POST"]).toContain(c.method);
      if (c.method === "POST") expect(c.url).toMatch(/\/storage\/v1\/object\/list\//);
      if (c.url.includes("/rest/v1/")) expect(c.method).toBe("HEAD");
    }
    // API routes only get a preflight, and dynamic routes are not guessed at.
    expect(calls.filter((c) => c.url.includes("/api/")).every((c) => c.method === "OPTIONS")).toBe(true);
    expect(calls.some((c) => c.url.includes("[id]"))).toBe(false);
  });

  it("never prints a key's value, a row or a file name", async () => {
    const { findings, notes } = await scanUrl(APP, { fetch: fakeFetch([]), project });
    const out = JSON.stringify({ findings, notes });
    expect(out).not.toContain(SERVICE);
    expect(out).not.toContain(SERVICE.slice(10, 40));
    expect(out).not.toContain(ANON);
    expect(out).not.toContain("passport");
    expect(out).toContain("42 rows");
  });

  it("stops early and says why when the page won't load", async () => {
    const { findings, notes } = await scanUrl("https://nothing.example.com", { fetch: async () => new Response(null, { status: 503 }) });
    expect(findings).toEqual([]);
    expect(notes[0]).toContain("HTTP 503");
  });

  it("only takes scripts from the app's own origin", () => {
    expect(scriptUrls('<script src="/a.js"></script><script src="https://evil.example.net/b.js"></script><link rel="modulepreload" href="/c.mjs">', APP)).toEqual([
      `${APP}/a.js`,
      `${APP}/c.mjs`,
    ]);
  });

  it("reads Supabase URLs and anon keys but not service-role keys as anon", () => {
    expect(supabaseFromBundle(`"${SUPA}" "${ANON}" "${SERVICE}"`)).toEqual({ urls: [SUPA], anonKeys: [ANON] });
  });
});

describe("CLI", () => {
  it("parses options", () => {
    expect(parseArgs(["scan", "app", "--url=https://x.example.com", "--yes", "--only", "open-cors,public-bucket"])).toMatchObject({
      command: "scan",
      path: "app",
      url: "https://x.example.com",
      yes: true,
      only: ["open-cors", "public-bucket"],
    });
    expect(parseArgs(["scan", "--only", "made-up"])).toMatch(/Unknown check/);
    expect(parseArgs(["scan", "--url"])).toMatch(/needs a value/);
  });

  it("won't run --url without confirmation when nobody can be asked", async () => {
    const errors: string[] = [];
    const original = console.error;
    console.error = (...a: unknown[]) => void errors.push(a.join(" "));
    try {
      expect(await main(["scan", "fixtures/demo-app", "--url", "https://x.example.com"])).toBe(2);
    } finally {
      console.error = original;
    }
    expect(errors.join("\n")).toMatch(/Only scan code and apps you own/);
    expect(errors.join("\n")).toMatch(/--yes to confirm that you own x\.example\.com/);
  });

  it("exits 1 on the demo app's high findings and 0 on a clean folder", async () => {
    const log = console.log;
    const err = console.error;
    console.log = () => {};
    console.error = () => {};
    try {
      expect(await main(["scan", "fixtures/demo-app"])).toBe(1);
      expect(await main(["scan", "docs"])).toBe(0);
    } finally {
      console.log = log;
      console.error = err;
    }
  });
});
