import { finding } from "../finding.js";
import { baseName } from "../files.js";
import { lineAt, stripJsComments } from "../text.js";
import type { Finding, Project } from "../types.js";

/**
 * open-cors: the server tells browsers that any website may call it with the
 * visitor's cookies. That happens when it echoes the caller's Origin (or uses
 * origin: true / "*") together with Allow-Credentials.
 */

const CODE = /\.(?:[cm]?[jt]sx?)$/;
const CREDENTIALS_HEADER = /["'`]Access-Control-Allow-Credentials["'`]\s*[,:]\s*["'`]?true\b/i;
const ORIGIN_HEADER = /["'`]Access-Control-Allow-Origin["'`]\s*[,:]\s*([^)\n;]+)/gi;
/** The value is the caller's own Origin header. */
const REFLECTED = /\borigin\b|headers\.get\(\s*["'`]origin["'`]\s*\)|req(?:uest)?\.headers\.origin|req\.get\(\s*["'`]origin["'`]\s*\)|req\.header\(\s*["'`]origin["'`]\s*\)/i;
/** Allow-lists: a check against a list or a function before the origin is echoed. */
const ALLOW_LIST = /\b(?:allowed|allow|trusted|whitelist|allowlist)(?:Origins?|_origins?|Hosts?)\b\s*(?:\.|\[)|\.includes\(\s*origin\s*\)|\.has\(\s*origin\s*\)|\.test\(\s*origin\s*\)|origin\s*===\s*["'`]|\.endsWith\(/i;

export function checkOpenCors(project: Project): Finding[] {
  const findings: Finding[] = [];

  for (const file of project.find((p) => CODE.test(p) && !p.endsWith(".d.ts"))) {
    const code = stripJsComments(file.text);

    // 1. Headers set by hand: echo the Origin header back with credentials allowed.
    if (CREDENTIALS_HEADER.test(code) && !ALLOW_LIST.test(code)) {
      for (const m of code.matchAll(ORIGIN_HEADER)) {
        const value = m[1]!.trim();
        if (!REFLECTED.test(value) && !/^["'`]\*["'`]/.test(value)) continue;
        findings.push(
          finding("open-cors", {
            location: file.path,
            line: lineAt(code, m.index),
            message: /\*/.test(value)
              ? "Access-Control-Allow-Origin is * while credentials are allowed, a setup that frameworks often turn into echoing any origin."
              : "The caller's Origin is echoed into Access-Control-Allow-Origin with credentials allowed, so any website can make signed-in requests here and read the answers.",
            fix: "Compare the Origin against a fixed list of your own domains, set the header only when it matches, and leave Allow-Credentials off for everyone else.",
          }),
        );
      }
    }

    // 2. The cors() middleware (Express, Hono, Fastify, Koa) with every origin and credentials.
    for (const m of code.matchAll(/\bcors\s*\(\s*\{([\s\S]*?)\}\s*\)/g)) {
      const opts = m[1]!;
      if (!/\bcredentials\s*:\s*true\b/.test(opts)) continue;
      const anyOrigin =
        /\borigin\s*:\s*(?:true\b|["'`]\*["'`])/.test(opts) ||
        /\borigin\s*:\s*\(?\s*(?:origin|o)\s*\)?\s*=>\s*(?:origin|o)\b/.test(opts) ||
        /\borigin\s*:\s*\([^)]*\)\s*=>\s*\{?\s*(?:return\s+)?(?:cb|callback)\s*\(\s*null\s*,\s*true\s*\)/.test(opts);
      if (!anyOrigin) continue;
      findings.push(
        finding("open-cors", {
          location: file.path,
          line: lineAt(code, m.index),
          message: "cors() accepts every origin and allows credentials, so any website can make signed-in requests here and read the answers.",
          fix: "Pass origin a fixed list of your own domains, or drop credentials: true if no browser needs to send cookies.",
        }),
      );
    }
  }

  // 3. Static headers in vercel.json or netlify.toml can't echo an origin, but * with credentials is still a mistake worth naming.
  for (const file of project.find((p) => baseName(p) === "vercel.json")) {
    const text = file.text;
    if (/"Access-Control-Allow-Origin"\s*,?\s*"?(?:value"\s*:\s*)?"\*"/i.test(text) && /"Access-Control-Allow-Credentials"[\s\S]{0,40}"true"/i.test(text)) {
      const idx = text.search(/Access-Control-Allow-Origin/i);
      findings.push(
        finding("open-cors", {
          location: file.path,
          line: lineAt(text, idx),
          message: "vercel.json sends Access-Control-Allow-Origin: * together with Allow-Credentials: true.",
          fix: "Name your own domains instead of *, or remove Allow-Credentials if no browser needs to send cookies.",
        }),
      );
    }
  }

  return findings;
}
