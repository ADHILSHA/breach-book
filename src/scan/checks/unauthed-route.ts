import { finding } from "../finding.js";
import { hasAuthSignal, isWebhookPath, routeFiles, usesPrivilegedData } from "../routes.js";
import { lineAt, stripJsComments } from "../text.js";
import type { Finding, Project } from "../types.js";

/**
 * unauthed-route: a server route that reads or writes stored data with a
 * privileged client (one that skips row-level security or Firebase rules) and
 * never checks who is calling. Webhook routes are left to unsigned-webhook.
 */

/** Middleware that checks auth and covers the route protects it. */
function protectedByMiddleware(project: Project): (urlPath: string) => boolean {
  const mw = project.files.find((f) => /^(?:src\/)?middleware\.[cm]?[jt]s$/.test(f.path) || /^(?:src\/)?proxy\.[cm]?[jt]s$/.test(f.path));
  if (!mw) return () => false;
  const code = stripJsComments(mw.text);
  const checksAuth = hasAuthSignal(code) || /\bclerkMiddleware\b|\bauthMiddleware\b|\bwithAuth\b|\bupdateSession\s*\(/.test(code);
  if (!checksAuth) return () => false;
  const matchers = [...code.matchAll(/["'`](\/[^"'`]*)["'`]/g)].map((m) => m[1]!);
  if (!/\bmatcher\b/.test(code) || matchers.length === 0) return () => true;
  return (urlPath) =>
    matchers.some((m) => {
      const prefix = m.replace(/\/:path\*.*$|\(.*$|\/\*.*$/, "");
      return urlPath === prefix || urlPath.startsWith(prefix.endsWith("/") ? prefix : prefix + "/") || prefix === "" || prefix === "/";
    });
}

export function checkUnauthedRoute(project: Project): Finding[] {
  const findings: Finding[] = [];
  const covered = protectedByMiddleware(project);
  for (const route of routeFiles(project)) {
    if (isWebhookPath(route.urlPath) || isWebhookPath(route.file.path)) continue;
    if (!usesPrivilegedData(route.code) || hasAuthSignal(route.code) || covered(route.urlPath)) continue;
    const first = route.methods[0]!;
    const methods = route.methods.map((m) => m.method).join(", ");
    findings.push(
      finding("unauthed-route", {
        location: route.file.path,
        line: lineAt(route.code, first.index),
        message: `${route.urlPath} (${methods}) uses a client that skips your data rules and never checks who is calling, so anyone who finds the URL gets the answer.`,
        fix: "Check the signed-in user at the top of the handler and return 401 when there is none, then scope the query to that user.",
      }),
    );
  }
  return findings;
}
