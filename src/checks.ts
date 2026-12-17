/**
 * The 7 checks Breach Book v1 ships. Every playbook entry maps to exactly one of
 * these, and every check needs at least two entries before launch.
 *
 * The scanner that runs them lands in milestone 2. This file is the single list
 * that entries, the CLI and the docs all read from.
 */

export type Severity = "high" | "medium";

export interface CheckInfo {
  id: string;
  title: string;
  /** What the mistake is, in one line. */
  catches: string;
  /** What the repo scan reads. */
  repoScan: string;
  /** What the read-only URL scan reads against an app the user owns, or null if the check has no URL mode. */
  urlScan: string | null;
  /** High findings fail the GitHub Action. */
  severity: Severity;
}

export const CHECKS = [
  {
    id: "supabase-open-table",
    title: "Supabase table open to the public key",
    catches: "Tables readable with the public anon key (row-level security off)",
    repoScan: "Migrations and policies",
    urlScan: "Reads 1 row count, never row data",
    severity: "high",
  },
  {
    id: "secret-in-bundle",
    title: "Secret key shipped to the browser",
    catches: "Service-role or private API keys shipped to the browser",
    repoScan: "Env usage in client code",
    urlScan: "Public JS bundle",
    severity: "high",
  },
  {
    id: "firebase-open-rules",
    title: "Firebase rules open to everyone",
    catches: "Firestore or Realtime Database rules open to everyone",
    repoScan: "Rules files",
    urlScan: null,
    severity: "high",
  },
  {
    id: "public-bucket",
    title: "Storage bucket serves private files",
    catches: "Storage buckets that list or serve private files",
    repoScan: "Storage config",
    urlScan: "Bucket listing only",
    severity: "high",
  },
  {
    id: "unauthed-route",
    title: "API route with no auth check",
    catches: "API routes with no auth check",
    repoScan: "Route handlers",
    urlScan: null,
    severity: "medium",
  },
  {
    id: "unsigned-webhook",
    title: "Payment webhook skips the signature check",
    catches: "Payment webhooks that skip signature checks",
    repoScan: "Webhook handlers",
    urlScan: null,
    severity: "high",
  },
  {
    id: "open-cors",
    title: "CORS allows any origin with credentials",
    catches: "CORS that allows any origin with credentials",
    repoScan: "Server config",
    urlScan: "Response headers",
    severity: "medium",
  },
] as const satisfies readonly CheckInfo[];

export type CheckId = (typeof CHECKS)[number]["id"];

export const CHECK_IDS: readonly CheckId[] = CHECKS.map((c) => c.id);

export function isCheckId(value: unknown): value is CheckId {
  return typeof value === "string" && (CHECK_IDS as readonly string[]).includes(value);
}
