import { finding } from "../finding.js";
import { lineAt, stripSqlComments } from "../text.js";
import type { Finding, Project } from "../types.js";

/**
 * supabase-open-table: a table in the public schema that row-level security
 * never protects, a policy that lets anyone with the public anon key read or
 * change every row, or a SECURITY DEFINER function anyone can call that skips
 * row-level security without checking who is calling.
 *
 * Reads every .sql file in path order (Supabase runs migrations in that order)
 * and keeps the last word on each table.
 */

const IDENT = String.raw`(?:"[^"]+"|[A-Za-z_][\w$]*)`;
const NAME = String.raw`(${IDENT}(?:\s*\.\s*${IDENT})?)`;

interface TableState {
  file: string;
  line: number;
  rls: boolean;
  /** Where RLS was last turned off, if it was. */
  disabledAt?: { file: string; line: number };
}

function normalise(raw: string): { schema: string; table: string } {
  const parts = raw.split(".").map((p) => p.trim().replace(/^"|"$/g, ""));
  return parts.length === 2 ? { schema: parts[0]!.toLowerCase(), table: parts[1]! } : { schema: "public", table: parts[0]! };
}

export function checkSupabaseOpenTable(project: Project): Finding[] {
  const sqlFiles = project.find((p) => p.endsWith(".sql"));
  const tables = new Map<string, TableState>();
  const findings: Finding[] = [];
  const revoked = revokedFunctions(sqlFiles.map((f) => stripSqlComments(f.text)));

  for (const file of sqlFiles) {
    const sql = stripSqlComments(file.text);

    const create = new RegExp(String.raw`\bcreate\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?${NAME}`, "gi");
    for (const m of sql.matchAll(create)) {
      const { schema, table } = normalise(m[1]!);
      if (schema !== "public") continue;
      if (!tables.has(table)) tables.set(table, { file: file.path, line: lineAt(sql, m.index), rls: false });
    }

    const alter = new RegExp(
      String.raw`\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${NAME}\s+(enable|disable|force|no\s+force)\s+row\s+level\s+security`,
      "gi",
    );
    for (const m of sql.matchAll(alter)) {
      const { schema, table } = normalise(m[1]!);
      if (schema !== "public") continue;
      const state = tables.get(table);
      if (!state) continue;
      const verb = m[2]!.toLowerCase();
      if (verb === "enable" || verb === "force") {
        state.rls = true;
        state.disabledAt = undefined;
      } else if (verb === "disable") {
        state.rls = false;
        state.disabledAt = { file: file.path, line: lineAt(sql, m.index) };
      }
    }

    const drop = new RegExp(String.raw`\bdrop\s+table\s+(?:if\s+exists\s+)?${NAME}`, "gi");
    for (const m of sql.matchAll(drop)) {
      const { schema, table } = normalise(m[1]!);
      if (schema === "public") tables.delete(table);
    }

    // A read policy that is open to everyone: using (true) for select or all, for the anon or public role (or no role named).
    const policy = new RegExp(String.raw`\bcreate\s+policy\s+(?:"[^"]*"|\w+)\s+on\s+${NAME}([\s\S]*?);`, "gi");
    for (const m of sql.matchAll(policy)) {
      const { schema, table } = normalise(m[1]!);
      // Supabase Storage keeps every file as a row in storage.objects, guarded by the same policies.
      const storageObjects = schema === "storage" && table.toLowerCase() === "objects";
      if (schema !== "public" && !storageObjects) continue;
      const body = m[2]!.toLowerCase().replace(/\s+/g, " ");
      const forClause = /\bfor (select|all|insert|update|delete)\b/.exec(body)?.[1] ?? "all";
      const roles = /\bto ([\w\s,"]+?)(?= using| with|$)/.exec(body)?.[1] ?? "public";
      const openRole = /\b(public|anon)\b/.test(roles);
      if (!openRole) continue;
      const openUsing = /\busing \(\s*true\s*\)/.test(body);
      const openCheck = /\bwith check \(\s*true\s*\)/.test(body);
      if (storageObjects) {
        // Reading files is the bucket check's job (a public bucket of avatars is fine). Writing is not.
        if (forClause === "select" || !(openUsing || openCheck)) continue;
        const act = forClause === "insert" ? "upload" : forClause === "update" ? "replace" : forClause === "delete" ? "delete" : "upload, replace or delete";
        findings.push(
          finding("supabase-open-table", {
            location: file.path,
            line: lineAt(sql, m.index),
            message: `A ${forClause} policy on storage.objects lets anyone with the public anon key ${act} files in your buckets.`,
            fix: `Give the policy to the authenticated role and tie it to the bucket and the file's owner, for example with check (bucket_id = 'your-bucket' and owner_id = (select auth.uid())::text).`,
          }),
        );
        continue;
      }
      const reads = forClause === "select" || forClause === "all";
      if (reads && openUsing) {
        findings.push(
          finding("supabase-open-table", {
            location: file.path,
            line: lineAt(sql, m.index),
            message: `A policy on "${table}" lets anyone with the public anon key read every row (using (true)).`,
            fix: `If "${table}" holds anything private, limit the policy to the signed-in owner, for example using (auth.uid() = owner_id), and to the authenticated role.`,
          }),
        );
      } else if (!reads && (openUsing || openCheck)) {
        findings.push(
          finding("supabase-open-table", {
            location: file.path,
            line: lineAt(sql, m.index),
            message: `A ${forClause} policy on "${table}" lets anyone with the public anon key change rows (${openCheck ? "with check (true)" : "using (true)"}).`,
            fix: `Give the policy to the authenticated role and tie it to the row's owner, for example using (auth.uid() = owner_id) with check (auth.uid() = owner_id).`,
          }),
        );
      }
    }

    findings.push(...openDefinerFunctions(file.path, sql, revoked));
  }

  for (const [table, state] of tables) {
    if (state.rls) continue;
    const at = state.disabledAt ?? { file: state.file, line: state.line };
    findings.push(
      finding("supabase-open-table", {
        location: at.file,
        line: at.line,
        message: state.disabledAt
          ? `Row-level security is turned off on public."${table}", so anyone with the public anon key can read and change it.`
          : `public."${table}" is created without row-level security, so anyone with the public anon key can read and change it.`,
        fix: `Add "alter table public.${table} enable row level security;" in a new migration, then add a policy for who may read each row.`,
      }),
    );
  }

  return findings;
}

/** Functions whose EXECUTE right was taken away from anon or public in any migration. */
function revokedFunctions(sqls: string[]): Set<string> {
  const names = new Set<string>();
  const revoke = new RegExp(String.raw`\brevoke\s+(?:all|execute)(?:\s+privileges)?\s+on\s+function\s+${NAME}[^;]*?\bfrom\s+([^;]+);`, "gi");
  for (const sql of sqls) {
    for (const m of sql.matchAll(revoke)) {
      if (/\b(public|anon)\b/i.test(m[2]!)) names.add(normalise(m[1]!).table.toLowerCase());
    }
  }
  return names;
}

/** Signs that a function body checks who is calling. */
const CALLER_CHECK = /\bauth\s*\.\s*(uid|jwt|role)\s*\(|\bcurrent_setting\s*\(\s*'request\.jwt|\bcurrent_user\b|\bsession_user\b/i;

/**
 * A SECURITY DEFINER function in the public schema runs with its owner's rights,
 * so row-level security does not apply inside it. Supabase lets the anon role
 * call new public functions through the API unless EXECUTE is revoked.
 */
function openDefinerFunctions(path: string, sql: string, revoked: Set<string>): Finding[] {
  const out: Finding[] = [];
  const head = new RegExp(String.raw`\bcreate\s+(?:or\s+replace\s+)?function\s+${NAME}\s*\(`, "gi");
  for (const m of sql.matchAll(head)) {
    const { schema, table: fn } = normalise(m[1]!);
    if (schema !== "public") continue;
    const statement = functionStatement(sql, m.index);
    const lower = statement.toLowerCase();
    if (!/\bsecurity\s+definer\b/.test(lower)) continue;
    if (/\breturns\s+(trigger|event_trigger)\b/.test(lower)) continue;
    if (revoked.has(fn.toLowerCase())) continue;
    if (CALLER_CHECK.test(statement)) continue;
    out.push(
      finding("supabase-open-table", {
        location: path,
        line: lineAt(sql, m.index),
        message: `public.${fn}() is SECURITY DEFINER, so it skips row-level security, and nothing in it checks who is calling. Anyone with the public anon key can call it.`,
        fix: `Check the caller inside the function (for example compare auth.uid() with the row's owner), or run "revoke execute on function public.${fn} from anon, public;" and call it only from the server.`,
      }),
    );
  }
  return out;
}

/** The text of one CREATE FUNCTION statement, including a dollar-quoted body. */
function functionStatement(sql: string, start: number): string {
  let i = start;
  while (i < sql.length) {
    const ch = sql[i];
    if (ch === ";") return sql.slice(start, i + 1);
    if (ch === "$") {
      const tag = /^\$[A-Za-z_]*\$/.exec(sql.slice(i))?.[0];
      if (tag) {
        const close = sql.indexOf(tag, i + tag.length);
        if (close === -1) return sql.slice(start);
        i = close + tag.length;
        continue;
      }
    }
    if (ch === "'") {
      const close = sql.indexOf("'", i + 1);
      if (close === -1) return sql.slice(start);
      i = close + 1;
      continue;
    }
    i++;
  }
  return sql.slice(start);
}
