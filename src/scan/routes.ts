import { stripJsComments } from "./text.js";
import type { Project, SourceFile } from "./types.js";

/** A server route handler file and the HTTP methods it exports. */
export interface RouteFile {
  file: SourceFile;
  /** Comment-free code. */
  code: string;
  /** URL path the file serves, such as /api/customers. */
  urlPath: string;
  methods: { method: string; index: number }[];
}

const APP_ROUTE = /(?:^|\/)app\/(.*\/)?route\.[cm]?[jt]sx?$/;
const PAGES_API = /(?:^|\/)pages\/api\/(.+)\.[cm]?[jt]sx?$/;
const METHOD_EXPORT = /\bexport\s+(?:async\s+)?(?:function\s+|const\s+)(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g;
const DEFAULT_EXPORT = /\bexport\s+default\b/g;

function appRoutePath(path: string): string {
  const m = APP_ROUTE.exec(path);
  const segments = (m?.[1] ?? "")
    .split("/")
    .filter(Boolean)
    .filter((s) => !/^\(.*\)$/.test(s) && !s.startsWith("@"));
  return "/" + segments.join("/");
}

/** Next.js route handlers (app router) and API routes (pages router). */
export function routeFiles(project: Project): RouteFile[] {
  const routes: RouteFile[] = [];
  for (const file of project.files) {
    if (APP_ROUTE.test(file.path)) {
      const code = stripJsComments(file.text);
      const methods = [...code.matchAll(METHOD_EXPORT)].map((m) => ({ method: m[1]!, index: m.index }));
      if (methods.length) routes.push({ file, code, urlPath: appRoutePath(file.path), methods });
    } else if (PAGES_API.test(file.path)) {
      const code = stripJsComments(file.text);
      const def = [...code.matchAll(DEFAULT_EXPORT)][0];
      const rest = PAGES_API.exec(file.path)![1]!.replace(/\/index$|^index$/, "");
      if (def) routes.push({ file, code, urlPath: "/api" + (rest ? "/" + rest : ""), methods: [{ method: "ANY", index: def.index }] });
    }
  }
  return routes;
}

/** Signs that the code checks who is calling. Any one of them in the file counts. */
export const AUTH_SIGNALS: RegExp[] = [
  /\bauth\.getUser\s*\(/, // Supabase
  /\bauth\.getSession\s*\(/,
  /\bauth\.getClaims\s*\(/,
  /\bgetServerSession\s*\(/, // NextAuth v4
  /\bgetToken\s*\(/,
  /(?<![.\w])auth\s*\(\s*\)/, // NextAuth v5, Clerk
  /\bcurrentUser\s*\(/, // Clerk
  /\bgetAuth\s*\(/, // Clerk, Firebase
  /\bverifyIdToken\s*\(/, // Firebase Admin
  /\bverifySessionCookie\s*\(/,
  /\bjwt\.verify\s*\(|\bjwtVerify\s*\(/,
  /\bvalidateRequest\s*\(/, // Lucia
  /\bwithAuth\b|\brequireAuth\b|\brequireUser\b|\bensureAuth\w*\b|\bisAuthenticated\b|\bwithApiAuthRequired\b|\bgetSessionUser\b|\bcheckAuth\b|\bauthorize\s*\(/,
  /\bkinde\b.*getUser|\bgetKindeServerSession\s*\(/,
  /headers(?:\(\))?\.get\(\s*["']authorization["']\s*\)|\bheaders\s*\[\s*["']authorization["']\s*\]|req\.headers\.authorization/i,
  /\bx-api-key\b|\bCRON_SECRET\b|\bAPI_SECRET\b/i,
];

export function hasAuthSignal(code: string): boolean {
  return AUTH_SIGNALS.some((p) => p.test(code));
}

/** Signs that the handler reads or writes stored data with a client that skips per-user rules. */
export const PRIVILEGED_DATA: RegExp[] = [
  /\bsupabaseAdmin\b|\badminClient\b|\bcreateAdminClient\s*\(|\bsupabaseServiceRole\b|SERVICE_ROLE/,
  /\bprisma\.\w+\.\w+\s*\(|\bdb\.(?:select|insert|update|delete|query|execute)\b|\bdrizzle\b.*\.(select|insert|update|delete)\(/,
  /\bfirebase-admin\b|\badminDb\b|\bgetFirestore\s*\(|\badmin\.firestore\s*\(/,
  /\bsql\s*`|\bpool\.query\s*\(|\bclient\.query\s*\(|\bknex\s*\(/,
  /\bmongoose\b|\.find(?:One)?\s*\(\s*\{|\bcollection\s*\(\s*["'`]/,
];

/** Any import that brings in a privileged client from another file. */
export function usesPrivilegedData(code: string): boolean {
  return PRIVILEGED_DATA.some((p) => p.test(code));
}

/** A path segment that says the route is meant to be called by outside services. */
export function isWebhookPath(path: string): boolean {
  return /(^|\/)(webhooks?|hooks?|callbacks?|stripe-webhook|ipn)(\/|$)/i.test(path);
}
