/**
 * Checks every playbook entry in entries/ against the format and the hard rule.
 *
 *   npm run check:entries            format and safety checks
 *   npm run check:entries -- --launch  also needs 25 entries and 2 per check
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { validateEntry, validateSet, type Entry, type Problem } from "../src/entries.js";

const LAUNCH_MIN_ENTRIES = 25;

async function main(): Promise<number> {
  const launch = process.argv.includes("--launch");
  const dir = "entries";
  const files = (await readdir(dir)).filter((f) => f.endsWith(".md") && !f.startsWith("_")).sort();

  const entries: Entry[] = [];
  const problems: Problem[] = [];
  for (const f of files) {
    const path = join(dir, f);
    const result = validateEntry(path, await readFile(path, "utf8"));
    problems.push(...result.problems);
    if (result.entry) entries.push(result.entry);
  }
  problems.push(...validateSet(entries, launch ? { requireCoverage: true, minEntries: LAUNCH_MIN_ENTRIES } : {}));

  for (const p of problems) console.error(`${p.file}: ${p.message}`);
  const summary = `${files.length} entr${files.length === 1 ? "y" : "ies"} checked, ${problems.length} problem${problems.length === 1 ? "" : "s"}`;
  if (problems.length > 0) {
    console.error(summary);
    return 1;
  }
  console.log(summary);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
