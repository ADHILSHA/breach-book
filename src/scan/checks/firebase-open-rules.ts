import { finding } from "../finding.js";
import { baseName } from "../files.js";
import { openRules, rulesService } from "../rules.js";
import { lineAt, stripJsComments } from "../text.js";
import type { Finding, Project } from "../types.js";

/**
 * firebase-open-rules: Firestore or Realtime Database rules that let everyone
 * read or write. Storage rules are covered by public-bucket.
 */

const WHO = {
  anyone: "anyone, signed in or not,",
  "anyone-until-date": "anyone (test-mode rules that stay open until a date)",
  "any-signed-in-user": "any signed-in user, including one who just signed up,",
} as const;

export function checkFirebaseOpenRules(project: Project): Finding[] {
  const findings: Finding[] = [];

  for (const file of project.find((p) => p.endsWith(".rules"))) {
    if (rulesService(file.text) !== "firestore") continue;
    const code = stripJsComments(file.text);
    for (const rule of openRules(file.text)) {
      findings.push(
        finding("firebase-open-rules", {
          location: file.path,
          line: lineAt(code, rule.index),
          message: `Firestore lets ${WHO[rule.who]} ${rule.ops.join(" and ")} ${rule.path || "these documents"}.`,
          fix: "Match each collection by name and allow access only when request.auth.uid owns the document, then test the rules in the emulator.",
        }),
      );
    }
  }

  // Realtime Database: database.rules.json (or whatever firebase.json names).
  for (const file of project.find((p) => /(^|\/)database\.rules\.json$/.test(p) || /\.rules\.json$/.test(baseName(p)))) {
    const code = stripJsComments(file.text);
    const pattern = /"\.(read|write)"\s*:\s*(true|"true"|"auth\s*!=\s*null")/g;
    for (const m of code.matchAll(pattern)) {
      // Only the root level opens the whole database; nested opens are reported too, since they open everything below.
      const anyone = m[2] === "true" || m[2] === '"true"';
      findings.push(
        finding("firebase-open-rules", {
          location: file.path,
          line: lineAt(code, m.index),
          message: `Realtime Database rules let ${anyone ? "anyone" : "any signed-in user"} ${m[1]} this path and everything under it.`,
          fix: 'Replace the open rule with one that checks the user owns the data, such as "auth != null && auth.uid === $uid".',
        }),
      );
    }
  }

  return findings;
}
