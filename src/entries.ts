import { parse as parseYaml } from "yaml";
import { CHECK_IDS, isCheckId, type CheckId } from "./checks.js";

/** One playbook entry, after its front matter is read. */
export interface Entry {
  id: string;
  title: string;
  check: CheckId;
  stack: string[];
  builder?: string;
  disclosed: string;
  fixed: string;
  disclosure: string;
  fixEvidence: string;
  impact: string;
  body: string;
  file: string;
}

export interface Problem {
  file: string;
  message: string;
}

export const REQUIRED_HEADINGS = ["## What went wrong", "## How to spot it", "## The fix"] as const;

/** The body is meant to be about 150 words. Outside these bounds the check fails. */
export const MIN_BODY_WORDS = 60;
export const MAX_BODY_WORDS = 260;

const FIELDS = [
  "id",
  "title",
  "check",
  "stack",
  "builder",
  "disclosed",
  "fixed",
  "disclosure",
  "fix_evidence",
  "impact",
] as const;

/**
 * Hosts a body may link to: documentation, standards and example placeholders.
 * Anything else in an entry's body is refused, so an entry can't point at an
 * affected app. Disclosure and fix links live in the front matter only.
 */
export const ALLOWED_BODY_HOSTS = [
  "example.com",
  "supabase.com",
  "firebase.google.com",
  "cloud.google.com",
  "nextjs.org",
  "docs.stripe.com",
  "stripe.com",
  "developer.mozilla.org",
  "owasp.org",
  "cheatsheetseries.owasp.org",
  "nodejs.org",
  "expressjs.com",
  "vercel.com",
];

/**
 * Patterns the hard rule forbids anywhere in an entry outside the two link
 * fields: keys and tokens (even revoked or fake-looking ones) and hosts that
 * point at a specific deployed app. This is a safety net, not a guarantee;
 * the maintainer still reads every entry.
 */
export const FORBIDDEN_PATTERNS: { name: string; pattern: RegExp }[] = [
  { name: "a JSON Web Token (such as a Supabase key)", pattern: /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}/ },
  { name: "a Supabase secret key", pattern: /\bsb_(secret|publishable)_[A-Za-z0-9_-]{8,}/ },
  { name: "a Stripe key or webhook secret", pattern: /\b(sk|rk|pk)_(live|test)_[A-Za-z0-9]{8,}|\bwhsec_[A-Za-z0-9]{8,}/ },
  { name: "an AWS access key", pattern: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: "a Google API key", pattern: /\bAIza[0-9A-Za-z_-]{30,}/ },
  { name: "an OpenAI or Anthropic key", pattern: /\bsk-(ant-|proj-)?[A-Za-z0-9_-]{20,}/ },
  { name: "a GitHub token", pattern: /\b(ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]{20,}/ },
  { name: "a Slack token", pattern: /\bxox[abprs]-[A-Za-z0-9-]{10,}/ },
  { name: "a private key", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "a Supabase project host", pattern: /\b[a-z0-9]{15,}\.supabase\.(co|in)\b/i },
  {
    name: "a Firebase or Google app host",
    pattern: /\b[a-z0-9-]+\.(firebaseio\.com|firebaseapp\.com|appspot\.com|web\.app)\b|firebasestorage\.googleapis\.com\/v0\/b\/[a-z0-9-]/i,
  },
  {
    name: "a deployed app host",
    pattern: /\b[a-z0-9-]+\.(lovable\.app|lovableproject\.com|vercel\.app|netlify\.app|bolt\.host|replit\.app|repl\.co|base44\.app|onrender\.com|fly\.dev|pages\.dev)\b/i,
  },
  { name: "an email address", pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z0-9.-]*[A-Za-z]{2,}\b/ },
];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^BB-\d{3}$/;
const SLUG = /^[a-z0-9][a-z0-9-]*$/;

/** Split a Markdown file into its YAML front matter and body. */
export function splitFrontMatter(text: string): { frontMatter: string; body: string } | null {
  const normalised = text.replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(normalised);
  if (!match) return null;
  return { frontMatter: match[1] ?? "", body: match[2] ?? "" };
}

function asDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value === "string" && ISO_DATE.test(value)) {
    const d = new Date(`${value}T00:00:00Z`);
    if (!Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value) return value;
  }
  return null;
}

function asHttpsUrl(value: unknown): URL | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

export function countWords(markdown: string): number {
  const prose = markdown.replace(/```[\s\S]*?```/g, " ").replace(/^#+ .*$/gm, " ");
  return prose.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

function hostAllowed(host: string): boolean {
  const h = host.toLowerCase();
  return ALLOWED_BODY_HOSTS.some((allowed) => h === allowed || h.endsWith(`.${allowed}`));
}

/** Read and check one entry file. Returns the entry when it is valid, and every problem found. */
export function validateEntry(file: string, text: string, today: string = new Date().toISOString().slice(0, 10)): {
  entry: Entry | null;
  problems: Problem[];
} {
  const problems: Problem[] = [];
  const fail = (message: string) => problems.push({ file, message });

  const parts = splitFrontMatter(text);
  if (!parts) {
    fail("missing front matter: the file must start with a --- block");
    return { entry: null, problems };
  }

  let data: Record<string, unknown>;
  try {
    const parsed: unknown = parseYaml(parts.frontMatter);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not a mapping");
    data = parsed as Record<string, unknown>;
  } catch (err) {
    fail(`front matter is not valid YAML (${(err as Error).message})`);
    return { entry: null, problems };
  }

  for (const key of Object.keys(data)) {
    if (!(FIELDS as readonly string[]).includes(key)) fail(`unknown field "${key}"`);
  }

  const id = data.id;
  if (typeof id !== "string" || !ID.test(id)) fail('id must look like "BB-001"');
  else {
    const base = file.split(/[\\/]/).pop() ?? file;
    if (!base.startsWith(`${id}-`) && base !== `${id}.md`) fail(`file name must start with the id (${id}-...)`);
  }

  const title = data.title;
  if (typeof title !== "string" || title.trim().length < 10) fail("title must describe the mistake in at least 10 characters");

  const check = data.check;
  if (!isCheckId(check)) fail(`check must be one of: ${CHECK_IDS.join(", ")}`);

  const stack = data.stack;
  if (!Array.isArray(stack) || stack.length === 0 || !stack.every((s) => typeof s === "string" && SLUG.test(s))) {
    fail("stack must be a non-empty list of lowercase names, such as [supabase, nextjs]");
  }

  const builder = data.builder;
  if (builder !== undefined && builder !== null && (typeof builder !== "string" || !SLUG.test(builder))) {
    fail("builder, when present, must be a lowercase name such as lovable");
  }

  const disclosed = asDate(data.disclosed);
  const fixed = asDate(data.fixed);
  if (!disclosed) fail("disclosed must be a date such as 2025-05-29");
  if (!fixed) fail("fixed must be a date such as 2025-06-10 (an entry needs public fix evidence)");
  if (disclosed && disclosed > today) fail("disclosed is in the future");
  if (fixed && fixed > today) fail("fixed is in the future");

  const disclosure = asHttpsUrl(data.disclosure);
  const fixEvidence = asHttpsUrl(data.fix_evidence);
  if (!disclosure) fail("disclosure must be an https link to the public disclosure");
  if (!fixEvidence) fail("fix_evidence must be an https link to the public fix evidence");
  if (disclosure && fixEvidence && disclosure.href === fixEvidence.href) {
    fail("disclosure and fix_evidence must be two different links");
  }
  for (const [field, url] of [
    ["disclosure", disclosure],
    ["fix_evidence", fixEvidence],
  ] as const) {
    if (url && (url.hostname === "example.com" || url.hostname.endsWith(".example.com"))) {
      fail(`${field} still points at the template's example.com placeholder`);
    }
  }

  const impact = data.impact;
  if (typeof impact !== "string" || impact.trim().length < 5) fail("impact must say what was exposed, as the disclosure reports it");

  // Body structure.
  const body = parts.body;
  let last = -1;
  for (const heading of REQUIRED_HEADINGS) {
    const at = body.search(new RegExp(`^${heading.replace(/ /g, "\\s+")}\\s*$`, "m"));
    if (at < 0) fail(`body is missing the heading "${heading}"`);
    else if (at < last) fail(`heading "${heading}" is out of order`);
    else last = at;
  }
  const words = countWords(body);
  if (words < MIN_BODY_WORDS || words > MAX_BODY_WORDS) {
    fail(`body has ${words} words; aim for about 150 (allowed ${MIN_BODY_WORDS} to ${MAX_BODY_WORDS})`);
  }

  // Hard-rule safety net: everything except the two link fields.
  const scanned = [
    ...Object.entries(data)
      .filter(([k]) => k !== "disclosure" && k !== "fix_evidence")
      .map(([, v]) => String(v)),
    body,
  ].join("\n");
  for (const { name, pattern } of FORBIDDEN_PATTERNS) {
    if (pattern.test(scanned)) fail(`contains what looks like ${name}; entries must not include keys, tokens or live targets`);
  }
  for (const match of body.matchAll(/\bhttps?:\/\/([^\s/)>\]"'`]+)/gi)) {
    const host = (match[1] ?? "").replace(/:\d+$/, "");
    if (!hostAllowed(host)) fail(`links to ${host}; the body may only link to documentation, not to an affected app`);
  }
  if (/^\s*(curl|wget|http|httpie)\s+\S*https?:\/\//im.test(body)) {
    fail("contains a request command; entries describe the mistake, never a request sequence");
  }

  if (problems.length > 0) return { entry: null, problems };
  return {
    entry: {
      id: id as string,
      title: (title as string).trim(),
      check: check as CheckId,
      stack: stack as string[],
      builder: typeof builder === "string" ? builder : undefined,
      disclosed: disclosed as string,
      fixed: fixed as string,
      disclosure: (disclosure as URL).href,
      fixEvidence: (fixEvidence as URL).href,
      impact: (impact as string).trim(),
      body,
      file,
    },
    problems,
  };
}

/** Checks that need the whole set: unique ids, and (for launch) coverage of every check. */
export function validateSet(entries: Entry[], options: { requireCoverage?: boolean; minEntries?: number } = {}): Problem[] {
  const problems: Problem[] = [];
  const seen = new Map<string, string>();
  for (const e of entries) {
    const prior = seen.get(e.id);
    if (prior) problems.push({ file: e.file, message: `id ${e.id} is already used by ${prior}` });
    else seen.set(e.id, e.file);
  }
  if (options.minEntries !== undefined && entries.length < options.minEntries) {
    problems.push({ file: "entries/", message: `${entries.length} entries; launch needs at least ${options.minEntries}` });
  }
  if (options.requireCoverage) {
    for (const check of CHECK_IDS) {
      const n = entries.filter((e) => e.check === check).length;
      if (n < 2) problems.push({ file: "entries/", message: `check ${check} has ${n} entries; every check needs at least 2` });
    }
  }
  return problems;
}
