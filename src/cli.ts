#!/usr/bin/env node
/**
 * breach-book scan [path] [--url <url>] [--json] [--sarif <file>] [--fail-on <level>] [--only <checks>] [--yes]
 *
 * Reads your code and, with --url, makes read-only requests to an app you own.
 * Writes nothing to your project except the SARIF file you name, never sends
 * your code anywhere, never prints a secret's value or a row of data.
 */
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { writeFile } from "node:fs/promises";
import { relative, resolve, sep } from "node:path";
import { CHECKS, isCheckId, type CheckId } from "./checks.js";
import { checkPageUrl, loadPlaybook, type PlaybookLink } from "./playbook.js";
import { readProject } from "./scan/files.js";
import { scanProject } from "./scan/index.js";
import type { Finding } from "./scan/types.js";
import { scanUrl } from "./url/index.js";
import { toSarif } from "./sarif.js";
import { VERSION } from "./version.js";

export const OWN_APPS_NOTICE = "Only scan code and apps you own. Breach Book is read-only: it changes nothing and prints no secrets or row data.";

const HELP = `Breach Book: catch the mistakes behind real, already-fixed data leaks.

Usage
  npx breach-book scan [path]            Check the code in path (default: this folder)
  npx breach-book scan --url <url>       Also run read-only checks against your deployed app
  npx breach-book checks                 List the 7 checks

Options
  --url <url>       Your own deployed app. Read-only: counts rows, never reads them.
  --yes             Confirm you own the app at --url without being asked.
  --only <ids>      Run only these checks, comma-separated.
  --json            Print findings as JSON.
  --sarif <file>    Also write findings from your code as SARIF, for GitHub code scanning.
  --fail-on <level> Exit with 1 on findings at this level or above: high (default), medium or none.
  --help            Show this help.

Exit code is 1 when a finding at the --fail-on level turns up, 2 on a usage error.

${OWN_APPS_NOTICE}`;

interface Args {
  command: string;
  path: string;
  url?: string;
  yes: boolean;
  json: boolean;
  only?: CheckId[];
  sarif?: string;
  failOn: "high" | "medium" | "none";
  help: boolean;
}

export function parseArgs(argv: string[]): Args | string {
  const args: Args = { command: "", path: ".", yes: false, json: false, failOn: "high", help: false };
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    const value = () => {
      const v = a.includes("=") ? a.slice(a.indexOf("=") + 1) : argv[++i];
      if (v === undefined || v.startsWith("--")) throw new Error(`${a.split("=")[0]} needs a value.`);
      return v;
    };
    try {
      if (a === "--help" || a === "-h") args.help = true;
      else if (a === "--yes" || a === "-y") args.yes = true;
      else if (a === "--json") args.json = true;
      else if (a === "--url" || a.startsWith("--url=")) args.url = value();
      else if (a === "--sarif" || a.startsWith("--sarif=")) args.sarif = value();
      else if (a === "--fail-on" || a.startsWith("--fail-on=")) {
        const level = value();
        if (level !== "high" && level !== "medium" && level !== "none") return `--fail-on must be high, medium or none, not ${level}.`;
        args.failOn = level;
      }
      else if (a === "--only" || a.startsWith("--only=")) {
        const ids = value().split(",").map((s) => s.trim()).filter(Boolean);
        const bad = ids.filter((id) => !isCheckId(id));
        if (bad.length) return `Unknown check: ${bad.join(", ")}. Run "breach-book checks" to see the list.`;
        args.only = ids as CheckId[];
      } else if (a.startsWith("-")) return `Unknown option: ${a}`;
      else rest.push(a);
    } catch (err) {
      return (err as Error).message;
    }
  }
  args.command = rest[0] ?? "";
  if (rest[1]) args.path = rest[1];
  if (rest.length > 2) return `Too many arguments: ${rest.slice(2).join(" ")}`;
  return args;
}

const forceColor = process.env.FORCE_COLOR !== undefined && process.env.FORCE_COLOR !== "0";
const useColor = (stdout.isTTY || forceColor) && !process.env.NO_COLOR;
const paint = (code: string) => (s: string) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
const bold = paint("1");
const dim = paint("2");
const red = paint("31");
const yellow = paint("33");
const green = paint("32");

/** Width to wrap findings at: the terminal's, kept between 60 and 100 columns. */
function outputWidth(): number {
  const cols = stdout.columns ?? 100;
  return Math.max(60, Math.min(100, cols));
}

const INDENT = "       ";

/** Wrap plain text to width with a hanging indent. A word longer than a line (a URL) gets a line of its own. */
export function wrapText(text: string, width: number, indent: string = INDENT): string[] {
  const room = Math.max(20, width - indent.length);
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (!line) line = word;
    else if (line.length + 1 + word.length <= room) line += ` ${word}`;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.map((l) => indent + l);
}

/** Wrap a labelled line ("Fix: ...") and dim only the label. */
function labelled(label: string, text: string, width: number): string[] {
  const lines = wrapText(`${label} ${text}`, width);
  lines[0] = lines[0]!.replace(label, dim(label));
  return lines;
}

export function formatFinding(f: Finding, links: PlaybookLink[], width: number = outputWidth()): string {
  const where = f.line ? `${f.location}:${f.line}` : f.location;
  const tag = f.severity === "high" ? red("HIGH  ") : yellow("MEDIUM");
  const lines = [`${tag} ${bold(f.check)}  ${where}`, ...wrapText(f.message, width), ...labelled("Fix:", f.fix, width)];
  if (links.length) {
    for (const l of links.slice(0, 2)) lines.push(...labelled("Real case:", `${l.id} ${l.title}`, width), INDENT + dim(l.url));
  } else {
    lines.push(...labelled("More:", checkPageUrl(f.check), width));
  }
  return lines.join("\n");
}

async function confirmOwnership(url: string, yes: boolean): Promise<boolean> {
  const host = new URL(url).host;
  if (yes) return true;
  if (!stdin.isTTY) {
    console.error(`--url only checks apps you own. Add --yes to confirm that you own ${host}.`);
    return false;
  }
  const rl = createInterface({ input: stdin, output: stdout });
  const answer = await rl.question(`--url only checks apps you own. Do you own ${host}? (y/N) `);
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}

export async function main(argv: string[]): Promise<number> {
  const parsed = parseArgs(argv);
  if (typeof parsed === "string") {
    console.error(parsed);
    console.error('Run "breach-book --help" for usage.');
    return 2;
  }
  if (parsed.help || parsed.command === "" || parsed.command === "help") {
    console.log(HELP);
    return parsed.command === "" && !parsed.help ? 2 : 0;
  }
  if (parsed.command === "checks") {
    for (const c of CHECKS) console.log(`${c.id.padEnd(20)} ${c.severity.padEnd(6)} ${c.catches}`);
    return 0;
  }
  if (parsed.command !== "scan") {
    console.error(`Unknown command: ${parsed.command}`);
    return 2;
  }

  if (parsed.url) {
    try {
      const u = new URL(parsed.url);
      if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
    } catch {
      console.error(`Not a web address: ${parsed.url}`);
      return 2;
    }
  }

  if (!parsed.json) console.error(dim(wrapText(OWN_APPS_NOTICE, outputWidth(), "").join("\n")));
  if (parsed.url && !(await confirmOwnership(parsed.url, parsed.yes))) return 2;

  const root = resolve(parsed.path);
  const project = await readProject(root);
  const findings = scanProject(project, parsed.only);
  const notes: string[] = [];
  if (parsed.url) {
    const result = await scanUrl(parsed.url, { project });
    const urlFindings = parsed.only ? result.findings.filter((f) => parsed.only!.includes(f.check)) : result.findings;
    findings.push(...urlFindings);
    notes.push(...result.notes);
  }
  const playbook = await loadPlaybook();
  const high = findings.filter((f) => f.severity === "high").length;

  if (parsed.sarif) {
    await writeFile(parsed.sarif, JSON.stringify(toSarif(findings, playbook, VERSION, { pathPrefix: sarifPrefix(root) }), null, 2) + "\n");
    if (!parsed.json) console.error(dim(`Wrote SARIF to ${parsed.sarif}.`));
  }

  if (parsed.json) {
    console.log(
      JSON.stringify(
        {
          filesRead: project.files.length,
          findings: findings.map((f) => ({ ...f, entries: playbook.get(f.check) ?? [], more: checkPageUrl(f.check) })),
          notes,
        },
        null,
        2,
      ),
    );
  } else {
    console.log(`Read ${project.files.length} file${project.files.length === 1 ? "" : "s"} in ${parsed.path === "." ? "this folder" : parsed.path}${parsed.url ? ` and checked ${parsed.url}` : ""}.\n`);
    for (const f of findings) console.log(formatFinding(f, playbook.get(f.check) ?? []) + "\n");
    for (const n of notes) console.log(dim(n));
    if (findings.length === 0) {
      const ran = parsed.only ? parsed.only.length : CHECKS.length;
      console.log(green(`No findings from the ${ran} check${ran === 1 ? "" : "s"} that ran.`));
    }
    else {
      const medium = findings.length - high;
      console.log(bold(`${findings.length} finding${findings.length === 1 ? "" : "s"}: ${high} high, ${medium} medium.`));
    }
  }
  if (parsed.failOn === "none") return 0;
  if (parsed.failOn === "medium") return findings.length > 0 ? 1 : 0;
  return high > 0 ? 1 : 0;
}

/** The scanned folder relative to where the scan runs, used to make SARIF paths repo-relative. */
function sarifPrefix(root: string): string {
  const rel = relative(process.cwd(), root).split(sep).join("/");
  return rel.startsWith("..") ? "" : rel;
}

// Run when called as a program, not when imported by tests.
const invoked = process.argv[1] ?? "";
if (/(?:^|[\\/])(?:cli\.[cm]?[jt]s|breach-book)$/.test(invoked)) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err: unknown) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(2);
    },
  );
}
