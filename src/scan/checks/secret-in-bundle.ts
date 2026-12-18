import { finding } from "../finding.js";
import { baseName } from "../files.js";
import { findSecretLiterals, isSecretName, publicPrefix } from "../secrets.js";
import { hasUseClient, isJsLike, lineAt, maskSecret, stripHashComments, stripJsComments } from "../text.js";
import type { Finding, Project, SourceFile } from "../types.js";

/**
 * secret-in-bundle: a secret key that ends up in the JavaScript every visitor
 * downloads. Three ways in:
 *  1. A secret-named variable with a public prefix (NEXT_PUBLIC_, VITE_, …), which
 *     the bundler copies into browser code by design.
 *  2. A secret passed through next.config's env option, which does the same.
 *  3. A secret written straight into client-side code.
 */

const ENV_READ = /\b(?:process\.env|import\.meta\.env)(?:\.([A-Z][A-Z0-9_]*)|\[\s*["']([A-Z][A-Z0-9_]*)["']\s*\])/g;
const CODE_EXT = /\.(?:[cm]?[jt]sx?|vue|svelte|astro)$/;

function isClientSide(file: SourceFile, code: string, usesVite: boolean): boolean {
  const p = file.path;
  if (hasUseClient(code)) return true;
  if (/(^|\/)(public|static)\//.test(p)) return true;
  if (/\.(vue|svelte|astro)$/.test(p)) return !/(^|\/)server\//.test(p);
  if (usesVite && /(^|\/)src\//.test(p) && !/(^|\/)(server|api|functions|supabase)\//.test(p)) return true;
  return false;
}

export function checkSecretInBundle(project: Project): Finding[] {
  const findings: Finding[] = [];
  const reported = new Set<string>();
  const usesVite = project.files.some((f) => /(^|\/)vite\.config\.[cm]?[jt]s$/.test(f.path));

  for (const file of project.find((p) => CODE_EXT.test(p) && !p.endsWith(".d.ts"))) {
    const code = isJsLike(file.path) || CODE_EXT.test(file.path) ? stripJsComments(file.text) : file.text;

    for (const m of code.matchAll(ENV_READ)) {
      const name = (m[1] ?? m[2])!;
      const prefix = publicPrefix(name);
      if (!prefix || !isSecretName(name)) continue;
      const key = `${file.path}:${name}`;
      if (reported.has(key)) continue;
      reported.add(key);
      reported.add(name);
      findings.push(
        finding("secret-in-bundle", {
          location: file.path,
          line: lineAt(code, m.index),
          message: `${name} looks like a secret, and the ${prefix} prefix copies its value into the JavaScript every visitor downloads.`,
          fix: `Rename it without the ${prefix} prefix, read it only in server code, and rotate the key, since every past build shipped it.`,
        }),
      );
    }

    if (/^next\.config\.[cm]?[jt]s$/.test(baseName(file.path))) {
      const envBlock = /\benv\s*:\s*\{([\s\S]*?)\}/.exec(code);
      if (envBlock) {
        for (const m of envBlock[1]!.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)) {
          if (!isSecretName(m[1]!) || reported.has(m[1]!)) continue;
          reported.add(m[1]!);
          findings.push(
            finding("secret-in-bundle", {
              location: file.path,
              line: lineAt(code, envBlock.index + envBlock[0].indexOf(m[0])),
              message: `next.config's env option inlines ${m[1]} into browser code, whatever its name.`,
              fix: `Take ${m[1]} out of next.config's env option, read it with process.env only in server code, and rotate the key.`,
            }),
          );
        }
      }
    }

    if (isClientSide(file, code, usesVite)) {
      for (const s of findSecretLiterals(code)) {
        findings.push(
          finding("secret-in-bundle", {
            location: file.path,
            line: lineAt(code, s.index),
            message: `A ${s.kind} (${maskSecret(s.value)}) is written into client-side code.`,
            fix: "Move the call that needs it to a server route, load the key from a server-only variable, and rotate it now.",
          }),
        );
      }
    }
  }

  // A public-prefixed secret that is only defined in an .env file still ships if anything reads it, so say so once.
  for (const file of project.find((p) => /^\.env(\.|$)/.test(baseName(p)))) {
    const text = stripHashComments(file.text);
    for (const m of text.matchAll(/^[ \t]*(?:export[ \t]+)?([A-Z][A-Z0-9_]*)[ \t]*=/gm)) {
      const name = m[1]!;
      const prefix = publicPrefix(name);
      if (!prefix || !isSecretName(name) || reported.has(name)) continue;
      reported.add(name);
      findings.push(
        finding("secret-in-bundle", {
          location: file.path,
          line: lineAt(text, m.index),
          message: `${name} looks like a secret, but the ${prefix} prefix tells the bundler to ship it to the browser.`,
          fix: `Rename it without the ${prefix} prefix and read it only in server code.`,
        }),
      );
    }
  }

  return findings;
}
