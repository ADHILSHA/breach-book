import { readdir, readFile } from "node:fs/promises";
import { parse } from "yaml";
import type { CheckId } from "./checks.js";
import { splitFrontMatter } from "./entries.js";

export const REPO_URL = "https://github.com/ADHILSHA/breach-book";

export interface PlaybookLink {
  id: string;
  title: string;
  url: string;
}

/** The page that explains a check, in this repo. */
export function checkPageUrl(check: CheckId): string {
  return `${REPO_URL}/blob/main/docs/checks/${check}.md`;
}

/**
 * Entries grouped by check, read from the entries folder that ships with the
 * package. Missing or unreadable entries are skipped: links are a help, not a
 * reason for a scan to fail.
 */
export async function loadPlaybook(dir: URL = new URL("../entries/", import.meta.url)): Promise<Map<string, PlaybookLink[]>> {
  const byCheck = new Map<string, PlaybookLink[]>();
  let files: string[] = [];
  try {
    files = (await readdir(dir)).filter((f) => f.endsWith(".md") && !f.startsWith("_")).sort();
  } catch {
    return byCheck;
  }
  for (const file of files) {
    try {
      const split = splitFrontMatter(await readFile(new URL(file, dir), "utf8"));
      if (!split) continue;
      const data = parse(split.frontMatter) as { id?: unknown; title?: unknown; check?: unknown };
      if (typeof data.id !== "string" || typeof data.title !== "string" || typeof data.check !== "string") continue;
      const list = byCheck.get(data.check) ?? [];
      list.push({ id: data.id, title: data.title, url: `${REPO_URL}/blob/main/entries/${file}` });
      byCheck.set(data.check, list);
    } catch {
      continue;
    }
  }
  return byCheck;
}
