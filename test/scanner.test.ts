import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHECK_IDS } from "../src/checks.js";
import { formatFinding, wrapText } from "../src/cli.js";
import { readProject } from "../src/scan/files.js";
import { scanFiles, scanProject } from "../src/scan/index.js";
import { findSecretLiterals, isSecretName } from "../src/scan/secrets.js";
import { maskSecret, stripJsComments, stripSqlComments } from "../src/scan/text.js";
import type { SourceFile } from "../src/scan/types.js";

const DEMO = join(import.meta.dirname, "..", "fixtures", "demo-app");

/** Where each planted mistake lives, from fixtures/demo-app/README.md. */
const PLANTED: Record<string, string> = {
  "supabase-open-table": "supabase/migrations/20261217000000_init.sql",
  "secret-in-bundle": "app/admin/page.tsx",
  "firebase-open-rules": "firestore.rules",
  "public-bucket": "supabase/migrations/20261217000000_init.sql",
  "unauthed-route": "app/api/customers/route.ts",
  "unsigned-webhook": "app/api/webhooks/stripe/route.ts",
  "open-cors": "middleware.ts",
};

async function demoFiles(): Promise<SourceFile[]> {
  return (await readProject(DEMO)).files;
}

const summary = (fs: { check: string; location: string }[]) => fs.map((f) => `${f.check} ${f.location}`).sort();

describe("the demo app", () => {
  it("finds each of the 7 planted mistakes exactly once, where it was planted", async () => {
    const findings = scanFiles(await demoFiles());
    expect(summary(findings)).toEqual(Object.entries(PLANTED).map(([c, f]) => `${c} ${f}`).sort());
  });

  it("finds the same mistakes with every PLANTED comment removed", async () => {
    const files = (await demoFiles()).map((f) => ({ ...f, text: f.text.replace(/^.*PLANTED.*$/gm, "") }));
    expect(summary(scanFiles(files))).toEqual(Object.entries(PLANTED).map(([c, f]) => `${c} ${f}`).sort());
  });

  it("finds the same mistakes with every comment line removed", async () => {
    const files = (await demoFiles()).map((f) => ({ ...f, text: f.text.replace(/^\s*(?:\/\/|--|#|\*|\/\*).*$/gm, "") }));
    expect(summary(scanFiles(files))).toEqual(Object.entries(PLANTED).map(([c, f]) => `${c} ${f}`).sort());
  });

  it("leaves the safe code alone: invoices, avatars, the server-side admin client and the home page", async () => {
    const text = JSON.stringify(scanFiles(await demoFiles()));
    expect(text).not.toMatch(/invoices"|"avatars"|lib\/supabase-admin|lib\/supabase-browser|app\/page\.tsx/);
  });

  it("finds nothing once each mistake is fixed the way the docs say", async () => {
    const fixes: Record<string, (t: string) => string> = {
      "supabase/migrations/20261217000000_init.sql": (t) =>
        t
          .replace("values ('invoice-pdfs', 'invoice-pdfs', true)", "values ('invoice-pdfs', 'invoice-pdfs', false)")
          .concat("\nalter table public.customers enable row level security;\n"),
      "app/admin/page.tsx": (t) => t.replace("NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY"),
      ".env.example": (t) => t.replace(/^NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY=.*$/m, ""),
      "firestore.rules": (t) => t.replace("allow read, write: if true;", "allow read, write: if request.auth != null && request.auth.uid == resource.data.ownerId;"),
      "app/api/customers/route.ts": (t) =>
        t.replace("export async function GET() {", 'export async function GET(request: Request) {\n  if (!request.headers.get("authorization")) return NextResponse.json({}, { status: 401 });'),
      "app/api/webhooks/stripe/route.ts": (t) =>
        t.replace("const event = await request.json();", 'const event = stripe.webhooks.constructEvent(await request.text(), sig, secret);'),
      "middleware.ts": (t) => t.replace("if (origin) {", "if (origin && ALLOWED_ORIGINS.includes(origin)) {"),
    };
    const files = (await demoFiles()).map((f) => ({ ...f, text: fixes[f.path]?.(f.text) ?? f.text }));
    expect(scanFiles(files)).toEqual([]);
  });

  it("reads only files under the folder, skipping node_modules and build output", async () => {
    const project = await readProject(join(import.meta.dirname, ".."));
    expect(project.files.some((f) => f.path.startsWith("node_modules/"))).toBe(false);
    expect(project.files.every((f) => !f.path.startsWith("/") && !f.path.includes(".."))).toBe(true);
  });

  it("finds no mistakes in Breach Book's own code outside the demo app", async () => {
    const project = await readProject(join(import.meta.dirname, ".."), { skip: ["fixtures"] });
    expect(scanProject(project)).toEqual([]);
  });
});

const one = (path: string, text: string, check?: string) => scanFiles([{ path, text }], check ? ([check] as never) : undefined);

describe("supabase-open-table", () => {
  const C = "supabase-open-table";
  it("reports a public table without RLS and one where RLS is switched off", () => {
    expect(one("m.sql", "create table todos (id int);", C)).toHaveLength(1);
    expect(
      scanFiles(
        [
          { path: "supabase/migrations/1.sql", text: "create table public.notes (id int);\nalter table public.notes enable row level security;" },
          { path: "supabase/migrations/2.sql", text: "alter table public.notes disable row level security;" },
        ],
        [C],
      ),
    ).toMatchObject([{ location: "supabase/migrations/2.sql", line: 1 }]);
  });
  it("follows migrations in order, so RLS added later counts", () => {
    expect(
      scanFiles(
        [
          { path: "supabase/migrations/1.sql", text: 'CREATE TABLE IF NOT EXISTS "public"."Notes" (id int);' },
          { path: "supabase/migrations/2.sql", text: 'ALTER TABLE ONLY "public"."Notes" ENABLE ROW LEVEL SECURITY;' },
        ],
        [C],
      ),
    ).toEqual([]);
  });
  it("skips tables outside the public schema and dropped tables", () => {
    expect(one("m.sql", "create table private.secrets (id int); create table public.tmp (id int); drop table public.tmp;", C)).toEqual([]);
  });
  it("reports a select policy open to anon with using (true), not one scoped to the owner", () => {
    const base = "create table public.posts (id int); alter table public.posts enable row level security;\n";
    expect(one("m.sql", base + 'create policy "all" on public.posts for select to anon using (true);', C)).toHaveLength(1);
    expect(one("m.sql", base + 'create policy "own" on public.posts for select to authenticated using (auth.uid() = owner_id);', C)).toEqual([]);
    expect(one("m.sql", base + 'create policy "auth" on public.posts for select to authenticated using (true);', C)).toEqual([]);
  });
  it("ignores SQL that is commented out", () => {
    expect(one("m.sql", "-- create table public.old (id int);\n/* create table public.older (id int); */", C)).toEqual([]);
  });
  it("reports insert and update policies that let anon change any row", () => {
    const base = "create table public.items (id int); alter table public.items enable row level security;\n";
    expect(one("m.sql", base + 'create policy "add" on public.items for insert to anon with check (true);', C)).toMatchObject([
      { message: expect.stringContaining("insert policy") },
    ]);
    expect(one("m.sql", base + 'create policy "edit" on public.items for update using (true) with check (true);', C)).toHaveLength(1);
    expect(one("m.sql", base + 'create policy "edit" on public.items for update to authenticated using (auth.uid() = owner_id);', C)).toEqual([]);
    expect(one("m.sql", base + 'create policy "add" on public.items for insert to anon with check (auth.uid() = owner_id);', C)).toEqual([]);
  });
  it("reports storage policies that let anon upload, replace or delete files, not ones that only read", () => {
    expect(one("m.sql", 'create policy "up" on storage.objects for insert to anon with check (true);', C)).toMatchObject([
      { message: expect.stringContaining("upload files") },
    ]);
    expect(one("m.sql", 'create policy "rm" on storage.objects for delete using (true);', C)).toMatchObject([
      { message: expect.stringContaining("delete files") },
    ]);
    expect(one("m.sql", 'create policy "read" on storage.objects for select to anon using (bucket_id = \'avatars\');', C)).toEqual([]);
    expect(one("m.sql", 'create policy "read" on storage.objects for select using (true);', C)).toEqual([]);
    expect(
      one("m.sql", 'create policy "own" on storage.objects for insert to authenticated with check (owner_id = (select auth.uid())::text);', C),
    ).toEqual([]);
    expect(one("m.sql", 'create policy "x" on auth.users for insert to anon with check (true);', C)).toEqual([]);
  });
  it("reports a SECURITY DEFINER function that never checks the caller", () => {
    const fn = (body: string, extra = "") =>
      `create or replace function public.record_usage(org uuid, n int) returns void\nlanguage plpgsql security definer set search_path = '' as $$\nbegin\n  ${body}\nend;\n$$;\n${extra}`;
    expect(one("m.sql", fn("insert into public.usage (org_id, amount) values (org, n);"), C)).toMatchObject([
      { line: 1, message: expect.stringContaining("public.record_usage()") },
    ]);
    expect(one("m.sql", fn("if not public.is_member(org, auth.uid()) then raise exception 'no'; end if;"), C)).toEqual([]);
    expect(one("m.sql", fn("insert into public.usage values (org, n);", "revoke execute on function public.record_usage from anon, public;"), C)).toEqual([]);
    expect(one("m.sql", fn("perform 1;").replace("security definer", "security invoker"), C)).toEqual([]);
    expect(
      one("m.sql", "create function public.on_signup() returns trigger language plpgsql security definer as $$ begin return new; end; $$;", C),
    ).toEqual([]);
  });
});

describe("secret-in-bundle", () => {
  const C = "secret-in-bundle";
  it("reports a secret with a public prefix in any code, and only once per file", () => {
    const code = "const k = process.env.VITE_STRIPE_SECRET_KEY; const j = process.env.VITE_STRIPE_SECRET_KEY;";
    expect(one("src/pay.ts", code, C)).toHaveLength(1);
    expect(one("src/a.ts", 'import.meta.env["NEXT_PUBLIC_OPENAI_API_KEY"]', C)).toHaveLength(1);
  });
  it("leaves public-by-design keys and server-only variables alone", () => {
    for (const name of ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_URL", "VITE_STRIPE_PUBLISHABLE_KEY", "NEXT_PUBLIC_FIREBASE_API_KEY", "SUPABASE_SERVICE_ROLE_KEY"]) {
      expect(one("a.ts", `process.env.${name}`, C)).toEqual([]);
    }
  });
  it("reports secrets passed through next.config env", () => {
    expect(one("next.config.mjs", "export default { env: { STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY } };", C)).toHaveLength(1);
  });
  it("reports a secret key written into a client component, masked", () => {
    const key = ["sk", "live", "A".repeat(24)].join("_");
    const found = one("app/pay.tsx", `"use client";\nconst stripe = new Stripe("${key}");`, C);
    expect(found).toHaveLength(1);
    expect(JSON.stringify(found)).not.toContain(key);
    // The same literal in server code is not a bundle problem.
    expect(one("app/api/pay/route.ts", `const stripe = new Stripe("${key}");`, C)).toEqual([]);
  });
  it("reports a public-prefixed secret defined only in an .env file", () => {
    expect(one(".env.local", "# comment\nNEXT_PUBLIC_DB_PASSWORD=hunter2\n", C)).toMatchObject([{ line: 2 }]);
    expect(one(".env.local", "# NEXT_PUBLIC_DB_PASSWORD=hunter2\n", C)).toEqual([]);
  });
  it("knows which names are secret", () => {
    expect(isSecretName("NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY")).toBe(true);
    expect(isSecretName("VITE_SUPABASE_ANON_KEY")).toBe(false);
  });
  it("tells a service-role JWT from an anon one without printing either", () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const jwt = (role: string) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ iss: "supabase", role })}.${"x".repeat(43)}`;
    expect(findSecretLiterals(`a="${jwt("service_role")}"`)).toMatchObject([{ kind: "Supabase service-role key" }]);
    expect(findSecretLiterals(`a="${jwt("anon")}"`)).toEqual([]);
    expect(maskSecret(jwt("service_role"))).not.toContain(jwt("service_role").slice(10));
  });
});

describe("firebase-open-rules", () => {
  const C = "firebase-open-rules";
  const fs = (body: string) => `rules_version = '2';\nservice cloud.firestore {\n  match /databases/{database}/documents {\n${body}\n  }\n}`;
  it("reports if true, no condition and test mode", () => {
    expect(one("firestore.rules", fs("match /chats/{id} { allow read, write: if true; }"), C)).toHaveLength(1);
    expect(one("firestore.rules", fs("match /chats/{id} { allow read; }"), C)).toHaveLength(1);
    expect(one("firestore.rules", fs("match /{document=**} { allow read, write: if request.time < timestamp.date(2027, 1, 1); }"), C)).toHaveLength(1);
  });
  it("reports any signed-in user on a recursive wildcard, but not on one collection", () => {
    expect(one("firestore.rules", fs("match /{document=**} { allow read: if request.auth != null; }"), C)).toHaveLength(1);
    expect(one("firestore.rules", fs("match /posts/{id} { allow read: if request.auth != null; }"), C)).toEqual([]);
  });
  it("leaves owner checks and commented-out rules alone", () => {
    expect(one("firestore.rules", fs("match /chats/{id} { allow read: if request.auth.uid == resource.data.owner; }"), C)).toEqual([]);
    expect(one("firestore.rules", fs("// allow read, write: if true;\n/* allow read; */"), C)).toEqual([]);
  });
  it("reports open Realtime Database rules", () => {
    expect(one("database.rules.json", '{ "rules": { ".read": true, ".write": "auth != null" } }', C)).toHaveLength(2);
    expect(one("database.rules.json", '{ "rules": { "users": { "$uid": { ".read": "auth != null && auth.uid === $uid" } } } }', C)).toEqual([]);
  });
});

describe("public-bucket", () => {
  const C = "public-bucket";
  it("reports a public bucket with a private-sounding name, not public media", () => {
    const sql = "insert into storage.buckets (id, name, public) values ('kyc-documents', 'kyc-documents', true), ('avatars', 'avatars', true), ('exports', 'exports', false);";
    expect(one("m.sql", sql, C)).toMatchObject([{ message: expect.stringContaining("kyc-documents") }]);
  });
  it("reports buckets switched to public, in config.toml and in createBucket", () => {
    expect(one("m.sql", "update storage.buckets set public = true where id = 'receipts';", C)).toHaveLength(1);
    expect(one("supabase/config.toml", "[storage.buckets.uploads]\npublic = true\n\n[storage.buckets.images]\npublic = true\n", C)).toHaveLength(1);
    expect(one("seed.ts", 'await supabase.storage.createBucket("contracts", { public: true });', C)).toHaveLength(1);
  });
  it("reports Firebase Storage rules that let anyone read", () => {
    const rules = "service firebase.storage {\n match /b/{bucket}/o {\n  match /{allPaths=**} { allow read: if true; }\n }\n}";
    expect(one("storage.rules", rules, C)).toHaveLength(1);
    expect(one("storage.rules", rules.replace("if true", "if request.auth.uid == 'x'"), C)).toEqual([]);
  });
});

describe("unauthed-route", () => {
  const C = "unauthed-route";
  const route = 'import { supabaseAdmin } from "@/lib/admin";\nexport async function GET() { return Response.json(await supabaseAdmin.from("users").select()); }';
  it("reports a privileged query with no auth check, in app and pages routers", () => {
    expect(one("app/api/users/route.ts", route, C)).toMatchObject([{ message: expect.stringContaining("/api/users (GET)") }]);
    expect(one("src/app/(admin)/api/users/route.ts", route, C)).toMatchObject([{ message: expect.stringContaining("/api/users") }]);
    expect(one("pages/api/users.ts", "export default async function h(req, res) { res.json(await prisma.user.findMany()); }", C)).toHaveLength(1);
  });
  it("leaves routes alone that check auth, don't touch data, or are webhooks", () => {
    expect(one("app/api/users/route.ts", route.replace("export async function GET() {", "export async function GET() { const { data } = await supabase.auth.getUser();"), C)).toEqual([]);
    expect(one("app/api/health/route.ts", "export function GET() { return Response.json({ ok: true }); }", C)).toEqual([]);
    expect(one("app/api/webhooks/clerk/route.ts", route, C)).toEqual([]);
  });
  it("trusts middleware that checks auth and covers the route", () => {
    const mw = { path: "middleware.ts", text: 'export default clerkMiddleware();\nexport const config = { matcher: ["/api/:path*"] };' };
    expect(scanFiles([{ path: "app/api/users/route.ts", text: route }, mw], [C])).toEqual([]);
  });
});

describe("unsigned-webhook", () => {
  const C = "unsigned-webhook";
  it("reports a Stripe webhook that skips constructEvent", () => {
    expect(one("app/api/stripe/webhook/route.ts", 'export async function POST(req: Request) { const e = await req.json(); if (e.type === "checkout.session.completed") {} }', C)).toHaveLength(1);
    expect(one("server/webhooks.js", 'app.post("/stripe", (req, res) => { if (req.body.type === "invoice.paid") {} });', C)).toHaveLength(1);
  });
  it("leaves verified webhooks and non-payment webhooks alone", () => {
    expect(
      one("app/api/stripe/webhook/route.ts", 'export async function POST(req: Request) { const e = stripe.webhooks.constructEvent(await req.text(), s, k); }', C),
    ).toEqual([]);
    expect(one("app/api/webhooks/github/route.ts", "export async function POST(req: Request) { const e = await req.json(); }", C)).toEqual([]);
  });
});

describe("open-cors", () => {
  const C = "open-cors";
  it("reports an echoed origin with credentials and cors() that accepts everything", () => {
    expect(one("server.ts", 'res.setHeader("Access-Control-Allow-Origin", req.headers.origin); res.setHeader("Access-Control-Allow-Credentials", "true");', C)).toHaveLength(1);
    expect(one("server.ts", "app.use(cors({ origin: true, credentials: true }));", C)).toHaveLength(1);
    expect(one("server.ts", "app.use(cors({ credentials: true, origin: (origin, cb) => cb(null, true) }));", C)).toHaveLength(1);
  });
  it("leaves allow-lists and credential-free wildcards alone", () => {
    expect(
      one("server.ts", 'if (allowedOrigins.includes(origin)) { res.setHeader("Access-Control-Allow-Origin", origin); res.setHeader("Access-Control-Allow-Credentials", "true"); }', C),
    ).toEqual([]);
    expect(one("server.ts", 'app.use(cors({ origin: ["https://example.com"], credentials: true }));', C)).toEqual([]);
    expect(one("server.ts", 'res.setHeader("Access-Control-Allow-Origin", "*");', C)).toEqual([]);
  });
});

describe("comment stripping", () => {
  it("keeps strings, URLs and line numbers", () => {
    const src = 'const a = "https://x"; // gone\n/* gone\n gone */ const b = `${"//"} ok`;';
    const out = stripJsComments(src);
    expect(out).toContain('"https://x"');
    expect(out).not.toContain("gone");
    expect(out).toContain('`${"//"} ok`');
    expect(out.split("\n")).toHaveLength(src.split("\n").length);
  });
  it("handles SQL quotes", () => {
    expect(stripSqlComments("select '--not a comment'; -- comment")).toContain("'--not a comment'");
  });
});

it("every check has a doc page", async () => {
  for (const id of CHECK_IDS) {
    const page = await readFile(join(import.meta.dirname, "..", "docs", "checks", `${id}.md`), "utf8");
    expect(page.startsWith(`# ${id}\n`)).toBe(true);
  }
});


describe("terminal output", () => {
  it("wraps long lines with a hanging indent and keeps links whole", () => {
    const lines = wrapText("one two three four five six seven eight nine ten", 30, "  ");
    expect(lines.every((l) => l.length <= 30 && l.startsWith("  "))).toBe(true);
    expect(lines.join(" ").replace(/\s+/g, " ").trim()).toBe("one two three four five six seven eight nine ten");
    expect(wrapText("see https://example.com/a/very/long/path/that/does/not/fit/anywhere ok", 30, "")).toContain(
      "https://example.com/a/very/long/path/that/does/not/fit/anywhere",
    );
  });
  it("puts each real case's link on its own line", () => {
    const text = formatFinding(
      { check: "open-cors", severity: "medium", location: "a.ts", line: 1, message: "m", fix: "f", source: "repo" },
      [{ id: "BB-014", title: "t", url: "https://example.com/BB-014" }],
      80,
    );
    expect(text.split("\n").map((l) => l.trim())).toContain("https://example.com/BB-014");
    expect(text.split("\n").every((l) => l.length <= 80)).toBe(true);
  });
});
