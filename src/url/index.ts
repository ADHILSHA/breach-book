import { finding } from "../scan/finding.js";
import { findSecretLiterals, jwtPayload } from "../scan/secrets.js";
import { maskSecret, stripSqlComments } from "../scan/text.js";
import { routeFiles } from "../scan/routes.js";
import type { Finding, Project } from "../scan/types.js";
import { makeHttp, type FetchLike, type Http } from "./http.js";

/**
 * Read-only checks against a deployed app the user owns.
 *
 * Hosts contacted: the app's own origin, the Supabase project its own bundle
 * names, and Firebase Storage for a bucket its own bundle names. Nothing else.
 * No row data is ever requested: table checks use HEAD for a row count, and
 * bucket checks only count whether a listing came back.
 */

export interface UrlScanOptions {
  fetch?: FetchLike;
  /** The local project, when the scan runs inside its repo. Adds table, bucket and route names. */
  project?: Project;
  maxScripts?: number;
}

export interface UrlScanResult {
  findings: Finding[];
  /** Plain notes on what was and wasn't checked. */
  notes: string[];
}

const MAX_HTML = 2_000_000;
const MAX_SCRIPT = 6_000_000;
const MAX_TABLES = 40;
const MAX_BUCKETS = 20;
const MAX_ROUTES = 20;
const PROBE_ORIGIN = "https://breach-book-cors-check.invalid";

export function scriptUrls(html: string, pageUrl: string): string[] {
  const origin = new URL(pageUrl).origin;
  const urls = new Set<string>();
  const add = (raw: string) => {
    try {
      const u = new URL(raw.replace(/&amp;/g, "&"), pageUrl);
      if (u.origin === origin && /\.m?js(?:$|\?)/.test(u.pathname + u.search)) urls.add(u.href);
    } catch {
      // not a URL
    }
  };
  for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) add(m[1]!);
  for (const m of html.matchAll(/<link\b[^>]*\brel\s*=\s*["'](?:modulepreload|preload)["'][^>]*\bhref\s*=\s*["']([^"']+\.m?js[^"']*)["']/gi)) add(m[1]!);
  return [...urls];
}

/** Supabase project URLs and public keys that a bundle names. */
export function supabaseFromBundle(js: string): { urls: string[]; anonKeys: string[] } {
  const urls = new Set<string>();
  for (const m of js.matchAll(/https:\/\/([a-z0-9]{20})\.supabase\.(?:co|in)\b/g)) urls.add(`https://${m[1]}.supabase.co`);
  const anonKeys = new Set<string>();
  for (const m of js.matchAll(/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g)) {
    if (jwtPayload(m[0])?.role === "anon") anonKeys.add(m[0]);
  }
  for (const m of js.matchAll(/\bsb_publishable_[A-Za-z0-9_-]{20,}/g)) anonKeys.add(m[0]);
  return { urls: [...urls], anonKeys: [...anonKeys] };
}

function namesFromBundle(js: string): { tables: string[]; buckets: string[]; firebaseBuckets: string[] } {
  const tables = new Set<string>();
  const buckets = new Set<string>();
  const firebaseBuckets = new Set<string>();
  for (const m of js.matchAll(/\.storage\.from\(\s*["'`]([\w-]{1,63})["'`]\s*\)/g)) buckets.add(m[1]!);
  for (const m of js.matchAll(/\/storage\/v1\/object\/(?:public|sign)\/([\w-]{1,63})\//g)) buckets.add(m[1]!);
  for (const m of js.matchAll(/(?<!storage)\.from\(\s*["'`]([a-z_][\w]{0,62})["'`]\s*\)\s*\.(?:select|insert|update|upsert|delete)\b/g)) tables.add(m[1]!);
  for (const m of js.matchAll(/\bstorageBucket\s*:\s*["'`]([\w.-]+\.(?:appspot\.com|firebasestorage\.app))["'`]/g)) firebaseBuckets.add(m[1]!);
  return { tables: [...tables], buckets: [...buckets], firebaseBuckets: [...firebaseBuckets] };
}

function namesFromProject(project: Project | undefined): { tables: string[]; buckets: string[]; routes: string[] } {
  if (!project) return { tables: [], buckets: [], routes: [] };
  const tables = new Set<string>();
  const buckets = new Set<string>();
  for (const f of project.find((p) => p.endsWith(".sql"))) {
    const sql = stripSqlComments(f.text);
    for (const m of sql.matchAll(/\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\s*\.\s*)?"?([a-z_]\w*)"?\s*\(/gi)) tables.add(m[1]!);
    for (const m of sql.matchAll(/\binsert\s+into\s+storage\.buckets\s*\([^)]*\)\s*values\s*\(\s*'([\w-]+)'/gi)) buckets.add(m[1]!);
  }
  const routes = routeFiles(project)
    .map((r) => r.urlPath)
    .filter((p) => !/\[|\]/.test(p));
  return { tables: [...tables], buckets: [...buckets], routes };
}

export async function scanUrl(rawUrl: string, options: UrlScanOptions = {}): Promise<UrlScanResult> {
  const url = new URL(rawUrl);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Only http and https URLs can be checked.");
  const http: Http = makeHttp(options.fetch);
  const findings: Finding[] = [];
  const notes: string[] = [];

  // 1. The page and its own JavaScript.
  const page = await http.getText(url.href, MAX_HTML);
  if (!page || page.status >= 400) {
    notes.push(`Couldn't load ${url.href}${page ? ` (HTTP ${page.status})` : ""}, so the URL checks didn't run.`);
    return { findings, notes };
  }
  const scripts = scriptUrls(page.text, page.url).slice(0, options.maxScripts ?? 60);
  const bundles: { url: string; text: string }[] = [{ url: page.url, text: page.text }];
  for (const s of scripts) {
    const res = await http.getText(s, MAX_SCRIPT);
    if (res && res.status < 400) bundles.push({ url: s, text: res.text });
  }
  notes.push(`Read the page and ${bundles.length - 1} of its own script file${bundles.length === 2 ? "" : "s"}.`);

  // secret-in-bundle
  for (const b of bundles) {
    for (const s of findSecretLiterals(b.text)) {
      findings.push(
        finding("secret-in-bundle", {
          source: "url",
          location: b.url,
          message: `A ${s.kind} (${maskSecret(s.value)}) is in JavaScript that every visitor downloads.`,
          fix: "Rotate the key now, move the code that needs it to the server, and keep it out of any public-prefixed variable.",
        }),
      );
    }
  }

  const allJs = bundles.map((b) => b.text).join("\n");
  const supa = supabaseFromBundle(allJs);
  const fromBundle = namesFromBundle(allJs);
  const fromProject = namesFromProject(options.project);

  // supabase-open-table and public-bucket, against the Supabase project the app itself uses.
  const supabaseUrl = supa.urls[0];
  const anon = supa.anonKeys[0];
  if (supabaseUrl && anon) {
    const auth = { apikey: anon, authorization: anon.startsWith("eyJ") ? `Bearer ${anon}` : "" };
    if (!auth.authorization) delete (auth as Partial<typeof auth>).authorization;
    const tables = [...new Set([...fromProject.tables, ...fromBundle.tables])].slice(0, MAX_TABLES);
    let checked = 0;
    for (const table of tables) {
      const res = await http.head(`${supabaseUrl}/rest/v1/${encodeURIComponent(table)}?select=*`, { ...auth, prefer: "count=exact" });
      if (!res) continue;
      checked++;
      const total = /\/(\d+)$/.exec(res.headers.get("content-range") ?? "")?.[1];
      if (res.status < 300 && total && Number(total) > 0) {
        findings.push(
          finding("supabase-open-table", {
            source: "url",
            location: `${supabaseUrl} table "${table}"`,
            message: `The public anon key can read "${table}": it reports ${total} row${total === "1" ? "" : "s"}. Breach Book asked only for the count and read no rows.`,
            fix: `Turn on row-level security for "${table}" and add a policy that limits each row to its owner.`,
          }),
        );
      }
    }
    notes.push(`Asked the app's Supabase project for row counts on ${checked} table${checked === 1 ? "" : "s"} (no row data).`);

    const buckets = [...new Set([...fromProject.buckets, ...fromBundle.buckets])].slice(0, MAX_BUCKETS);
    for (const bucket of buckets) {
      const res = await http.countListed(`${supabaseUrl}/storage/v1/object/list/${encodeURIComponent(bucket)}`, auth, { prefix: "", limit: 1, offset: 0 });
      if (res && res.status < 300 && res.count > 0) {
        findings.push(
          finding("public-bucket", {
            source: "url",
            location: `${supabaseUrl} bucket "${bucket}"`,
            message: `Anyone with the public anon key can list the files in "${bucket}". Breach Book asked for one entry and printed none.`,
            fix: `Remove the storage policy that lets the anon role select from "${bucket}", and serve files through signed URLs.`,
          }),
        );
      }
    }
    if (buckets.length) notes.push(`Tried to list ${buckets.length} Supabase bucket${buckets.length === 1 ? "" : "s"} (one entry each, names not printed).`);
  } else {
    notes.push("Found no Supabase project URL and public key in the app's own JavaScript, so table and bucket checks were skipped.");
  }

  for (const bucket of fromBundle.firebaseBuckets.slice(0, MAX_BUCKETS)) {
    const res = await http.countListedGet(`https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?maxResults=1`);
    if (res && res.status < 300 && res.count > 0) {
      findings.push(
        finding("public-bucket", {
          source: "url",
          location: `Firebase Storage bucket ${bucket}`,
          message: "Anyone can list the files in this Firebase Storage bucket. Breach Book asked for one entry and printed none.",
          fix: "Change the storage rules so reads need request.auth and a path that holds the user's id.",
        }),
      );
    }
  }

  // open-cors: preflight and HEAD with a made-up origin; no bodies are read.
  const paths = ["", ...fromProject.routes].slice(0, MAX_ROUTES + 1);
  const corsHeaders = { origin: PROBE_ORIGIN, "access-control-request-method": "GET" };
  for (const path of paths) {
    const target = new URL(path || url.pathname || "/", url.origin).href;
    // API routes get a preflight only: a HEAD would run the route's GET handler, which may do work.
    const probes = path ? [await http.options(target, corsHeaders)] : [await http.options(target, corsHeaders), await http.head(target, { origin: PROBE_ORIGIN })];
    for (const res of probes) {
      if (!res) continue;
      const allowOrigin = res.headers.get("access-control-allow-origin");
      const allowCreds = res.headers.get("access-control-allow-credentials");
      if (allowCreds?.toLowerCase() === "true" && (allowOrigin === PROBE_ORIGIN || allowOrigin === "*")) {
        findings.push(
          finding("open-cors", {
            source: "url",
            location: target,
            message: "A made-up website's origin was accepted with credentials allowed, so any site can make signed-in requests here and read the answers.",
            fix: "Only send Access-Control-Allow-Origin for your own domains, and only with credentials where a browser on those domains needs them.",
          }),
        );
        break;
      }
    }
  }
  notes.push(`Sent CORS preflights to ${paths.length} path${paths.length === 1 ? "" : "s"} on ${url.origin}.`);

  return { findings, notes };
}
