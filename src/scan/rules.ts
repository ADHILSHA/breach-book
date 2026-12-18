import { stripJsComments } from "./text.js";

/** A Firebase rules file (Firestore or Storage) and which service it is for. */
export function rulesService(text: string): "firestore" | "storage" | null {
  const code = stripJsComments(text);
  if (/\bservice\s+cloud\.firestore\b/.test(code)) return "firestore";
  if (/\bservice\s+firebase\.storage\b/.test(code)) return "storage";
  return null;
}

export interface OpenRule {
  /** Character offset of the allow statement. */
  index: number;
  /** Operations it allows, as written. */
  ops: string[];
  /** The match path it sits under, as written. */
  path: string;
  /** Who it lets in. */
  who: "anyone" | "anyone-until-date" | "any-signed-in-user";
}

/**
 * Find allow statements that let in everyone: no condition, "if true", the
 * test-mode "request.time < timestamp.date(...)", or, on a recursive wildcard
 * path, any signed-in user.
 */
export function openRules(text: string): OpenRule[] {
  const code = stripJsComments(text);
  const found: OpenRule[] = [];
  // Track the innermost match block for each allow statement.
  const stack: { path: string; depth: number }[] = [];
  let depth = 0;
  const token = /\bmatch\s+(\S+)\s*\{|\{|\}|\ballow\s+([a-z,\s]+?)\s*(?::\s*if\s+([^;]*?))?\s*;/g;
  for (const m of code.matchAll(token)) {
    if (m[1] !== undefined) {
      depth++;
      stack.push({ path: m[1], depth });
    } else if (m[0] === "{") {
      depth++;
    } else if (m[0] === "}") {
      if (stack.length && stack[stack.length - 1]!.depth === depth) stack.pop();
      depth--;
    } else if (m[2] !== undefined) {
      const ops = m[2].split(/[\s,]+/).filter(Boolean);
      if (!ops.some((op) => ["read", "get", "list", "write", "create", "update", "delete"].includes(op))) continue;
      const condition = (m[3] ?? "true").replace(/\s+/g, " ").trim();
      const path = stack[stack.length - 1]?.path ?? "";
      const recursive = /\{\w+=\*\*\}/.test(path);
      let who: OpenRule["who"] | null = null;
      if (condition === "true") who = "anyone";
      else if (/^request\.time\s*<\s*timestamp\.date\(/.test(condition)) who = "anyone-until-date";
      else if (recursive && /^request\.auth\s*!=\s*null$/.test(condition)) who = "any-signed-in-user";
      if (who) found.push({ index: m.index, ops, path, who });
    }
  }
  return found;
}
