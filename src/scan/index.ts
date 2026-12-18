import { CHECK_IDS, type CheckId } from "../checks.js";
import { checkFirebaseOpenRules } from "./checks/firebase-open-rules.js";
import { checkOpenCors } from "./checks/open-cors.js";
import { checkPublicBucket } from "./checks/public-bucket.js";
import { checkSecretInBundle } from "./checks/secret-in-bundle.js";
import { checkSupabaseOpenTable } from "./checks/supabase-open-table.js";
import { checkUnauthedRoute } from "./checks/unauthed-route.js";
import { checkUnsignedWebhook } from "./checks/unsigned-webhook.js";
import { makeProject, readProject, type WalkOptions } from "./files.js";
import type { Finding, Project, RepoCheck, SourceFile } from "./types.js";

export const REPO_CHECKS: Record<CheckId, RepoCheck> = {
  "supabase-open-table": checkSupabaseOpenTable,
  "secret-in-bundle": checkSecretInBundle,
  "firebase-open-rules": checkFirebaseOpenRules,
  "public-bucket": checkPublicBucket,
  "unauthed-route": checkUnauthedRoute,
  "unsigned-webhook": checkUnsignedWebhook,
  "open-cors": checkOpenCors,
};

/** Run the repo checks on a project. Pure: reads nothing beyond the files given. */
export function scanProject(project: Project, only: readonly CheckId[] = CHECK_IDS): Finding[] {
  const findings = only.flatMap((id) => REPO_CHECKS[id](project));
  return findings.sort(
    (a, b) =>
      (a.severity === b.severity ? 0 : a.severity === "high" ? -1 : 1) ||
      a.location.localeCompare(b.location) ||
      (a.line ?? 0) - (b.line ?? 0),
  );
}

export function scanFiles(files: SourceFile[], only?: readonly CheckId[]): Finding[] {
  return scanProject(makeProject(files), only);
}

export async function scanDirectory(root: string, options: WalkOptions & { only?: readonly CheckId[] } = {}): Promise<{ findings: Finding[]; filesRead: number }> {
  const project = await readProject(root, options);
  return { findings: scanProject(project, options.only), filesRead: project.files.length };
}

export type { Finding, Project, SourceFile } from "./types.js";
