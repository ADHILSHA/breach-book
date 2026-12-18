import { finding } from "../finding.js";
import { lineAt, stripSqlComments } from "../text.js";
import type { Finding, Project } from "../types.js";

/**
 * supabase-open-table: a table in the public schema that row-level security
 * never protects, or a policy that lets anyone with the public anon key read it.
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
      if (schema !== "public") continue;
      const body = m[2]!.toLowerCase().replace(/\s+/g, " ");
      const forClause = /\bfor (select|all|insert|update|delete)\b/.exec(body)?.[1] ?? "all";
      if (forClause !== "select" && forClause !== "all") continue;
      const roles = /\bto ([\w\s,"]+?)(?= using| with|$)/.exec(body)?.[1] ?? "public";
      const openRole = /\b(public|anon)\b/.test(roles);
      if (!openRole) continue;
      if (!/\busing \(\s*true\s*\)/.test(body)) continue;
      findings.push(
        finding("supabase-open-table", {
          location: file.path,
          line: lineAt(sql, m.index),
          message: `A policy on "${table}" lets anyone with the public anon key read every row (using (true)).`,
          fix: `If "${table}" holds anything private, limit the policy to the signed-in owner, for example using (auth.uid() = owner_id), and to the authenticated role.`,
        }),
      );
    }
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
