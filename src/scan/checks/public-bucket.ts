import { finding } from "../finding.js";
import { baseName } from "../files.js";
import { openRules, rulesService } from "../rules.js";
import { lineAt, stripHashComments, stripJsComments, stripSqlComments } from "../text.js";
import type { Finding, Project } from "../types.js";

/**
 * public-bucket: a storage bucket that serves files to anyone. Public buckets
 * are fine for avatars or site images, so a bucket whose name says it holds
 * public media is left alone; any other public bucket is reported.
 */

const PUBLIC_MEDIA = /^(?:public|avatars?|images?|img|assets?|static|media|logos?|icons?|thumbnails?|thumbs|banners?|covers?|profile[-_]?(?:pictures?|photos?|images?)|og[-_]?images?|marketing|blog|emojis?|stickers?|fonts?)$/i;

function sayPublic(bucket: string): boolean {
  return bucket.split(/[-_/]/).some((part) => PUBLIC_MEDIA.test(part)) || PUBLIC_MEDIA.test(bucket);
}

export function checkPublicBucket(project: Project): Finding[] {
  const findings: Finding[] = [];
  const report = (file: string, line: number, bucket: string) => {
    if (sayPublic(bucket)) return;
    findings.push(
      finding("public-bucket", {
        location: file,
        line,
        message: `The "${bucket}" bucket is public, so every file in it is served to anyone who has or guesses its path.`,
        fix: `Make "${bucket}" private, serve files through signed URLs with a short expiry, and add a storage policy that checks the owner.`,
      }),
    );
  };

  // Supabase: buckets created or switched to public in SQL.
  for (const file of project.find((p) => p.endsWith(".sql"))) {
    const sql = stripSqlComments(file.text);
    const insert = /\binsert\s+into\s+storage\.buckets\s*\(([^)]*)\)\s*values\s*([\s\S]*?);/gi;
    for (const m of sql.matchAll(insert)) {
      const cols = m[1]!.split(",").map((c) => c.trim().replace(/"/g, "").toLowerCase());
      const idCol = cols.indexOf("id") >= 0 ? cols.indexOf("id") : cols.indexOf("name");
      const publicCol = cols.indexOf("public");
      if (idCol < 0 || publicCol < 0) continue;
      for (const row of m[2]!.matchAll(/\(([^()]*)\)/g)) {
        const values = row[1]!.split(",").map((v) => v.trim());
        const bucket = values[idCol]?.replace(/^'|'$/g, "");
        if (bucket && /^true$/i.test(values[publicCol] ?? "")) report(file.path, lineAt(sql, m.index + m[0].indexOf(row[0])), bucket);
      }
    }
    const update = /\bupdate\s+storage\.buckets\s+set\s+public\s*=\s*true\s+where\s+(?:id|name)\s*=\s*'([^']+)'/gi;
    for (const m of sql.matchAll(update)) report(file.path, lineAt(sql, m.index), m[1]!);
  }

  // Supabase local config: [storage.buckets.<name>] public = true
  for (const file of project.find((p) => baseName(p) === "config.toml")) {
    const toml = stripHashComments(file.text);
    const section = /^\[storage\.buckets\.([\w-]+)\]([\s\S]*?)(?=^\[|$(?![\s\S]))/gm;
    for (const m of toml.matchAll(section)) {
      if (/^\s*public\s*=\s*true\b/m.test(m[2]!)) report(file.path, lineAt(toml, m.index), m[1]!);
    }
  }

  // Supabase JS: storage.createBucket("name", { public: true })
  for (const file of project.find((p) => /\.(?:[cm]?[jt]sx?)$/.test(p))) {
    const code = stripJsComments(file.text);
    for (const m of code.matchAll(/\bcreateBucket\(\s*["'`]([\w-]+)["'`]\s*,\s*\{[^}]*\bpublic\s*:\s*true/g)) {
      report(file.path, lineAt(code, m.index), m[1]!);
    }
  }

  // Firebase Storage rules that let anyone read.
  for (const file of project.find((p) => p.endsWith(".rules"))) {
    if (rulesService(file.text) !== "storage") continue;
    const code = stripJsComments(file.text);
    for (const rule of openRules(file.text)) {
      if (rule.who === "any-signed-in-user" && !rule.ops.some((op) => op === "read" || op === "list" || op === "get")) continue;
      if (!rule.ops.some((op) => ["read", "get", "list", "write", "create", "update", "delete"].includes(op))) continue;
      const who = rule.who === "any-signed-in-user" ? "any signed-in user" : "anyone";
      findings.push(
        finding("public-bucket", {
          location: file.path,
          line: lineAt(code, rule.index),
          message: `Storage rules let ${who} ${rule.ops.join(" and ")} every file under ${rule.path || "this path"}.`,
          fix: "Allow access only under a path that holds the user's id, such as match /users/{uid}/{file} with request.auth.uid == uid.",
        }),
      );
    }
  }

  return findings;
}
