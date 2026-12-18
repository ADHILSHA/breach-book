import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHECK_IDS, CHECKS } from "../src/checks.js";
import { countWords, validateEntry, validateSet, type Entry } from "../src/entries.js";

const TODAY = "2026-12-17";

const BODY = `## What went wrong

The app stored customer orders in a database table that the browser could read with the public key.
Row-level security was never turned on for that table, so the public key, which every visitor's browser
already has, could read every row. Nothing in the app's own pages showed the problem, because the pages
only asked for the signed-in user's rows.

## How to spot it

Look for tables in your migrations that never get \`enable row level security\`, or that have a policy
using \`true\` for reads. The check reads your migration and policy files for both.

## The fix

Turn row-level security on, then add a policy so each user reads only their own rows.

\`\`\`sql
alter table public.orders enable row level security;
create policy "own orders" on public.orders
  for select using (auth.uid() = user_id);
\`\`\`
`;

function entry(front: Record<string, string>, body = BODY): string {
  const base: Record<string, string> = {
    id: "BB-001",
    title: "Database tables readable with the public key",
    check: "supabase-open-table",
    stack: "[supabase, nextjs]",
    disclosed: "2025-05-29",
    fixed: "2025-06-10",
    disclosure: "https://security.example.org/advisory",
    fix_evidence: "https://vendor.example.net/changelog",
    impact: "personal data of users, as the disclosure reports it",
    ...front,
  };
  const lines = Object.entries(base)
    .filter(([, v]) => v !== "__omit__")
    .map(([k, v]) => `${k}: ${v}`);
  return `---\n${lines.join("\n")}\n---\n${body}`;
}

function problemsOf(text: string, file = "entries/BB-001-open-table.md"): string[] {
  return validateEntry(file, text, TODAY).problems.map((p) => p.message);
}

describe("checks registry", () => {
  it("has the 7 checks from the spec, each with a severity", () => {
    expect(CHECK_IDS).toEqual([
      "supabase-open-table",
      "secret-in-bundle",
      "firebase-open-rules",
      "public-bucket",
      "unauthed-route",
      "unsigned-webhook",
      "open-cors",
    ]);
    for (const c of CHECKS) expect(["high", "medium"]).toContain(c.severity);
  });
});

describe("validateEntry", () => {
  it("accepts a well-formed entry", () => {
    const { entry: parsed, problems } = validateEntry("entries/BB-001-open-table.md", entry({}), TODAY);
    expect(problems).toEqual([]);
    expect(parsed?.check).toBe("supabase-open-table");
    expect(parsed?.fixed).toBe("2025-06-10");
  });

  it("needs both the disclosure and the fix evidence", () => {
    const msgs = problemsOf(entry({ fix_evidence: "__omit__" }));
    expect(msgs.some((m) => m.startsWith("fix_evidence"))).toBe(true);
    expect(problemsOf(entry({ disclosure: "__omit__" })).some((m) => m.startsWith("disclosure"))).toBe(true);
  });

  it("needs a fixed date", () => {
    expect(problemsOf(entry({ fixed: "__omit__" })).some((m) => m.startsWith("fixed must be"))).toBe(true);
  });

  it("refuses the same link for both", () => {
    const same = "https://security.example.org/advisory";
    expect(problemsOf(entry({ disclosure: same, fix_evidence: same }))).toContain(
      "disclosure and fix_evidence must be two different links",
    );
  });

  it("refuses http links and the template's placeholder links", () => {
    expect(problemsOf(entry({ disclosure: "http://security.example.org/a" })).some((m) => m.startsWith("disclosure"))).toBe(true);
    expect(problemsOf(entry({ disclosure: "https://example.com/public-disclosure" }))).toContain(
      "disclosure still points at the template's example.com placeholder",
    );
  });

  it("refuses an unknown check and an unknown field", () => {
    expect(problemsOf(entry({ check: "sql-injection" })).some((m) => m.startsWith("check must be one of"))).toBe(true);
    expect(problemsOf(entry({ exploit: "x" }))).toContain('unknown field "exploit"');
  });

  it("needs the id to match the file name", () => {
    expect(problemsOf(entry({}), "entries/BB-002-open-table.md")).toContain("file name must start with the id (BB-001-...)");
  });

  it("refuses dates in the future and impossible dates", () => {
    expect(problemsOf(entry({ fixed: "2027-03-01" }))).toContain("fixed is in the future");
    expect(problemsOf(entry({ disclosed: "2025-02-30" })).some((m) => m.startsWith("disclosed must be"))).toBe(true);
  });

  it("needs the three headings in order", () => {
    const swapped = BODY.replace("## How to spot it", "## TEMP").replace("## The fix", "## How to spot it").replace("## TEMP", "## The fix");
    expect(problemsOf(entry({}, swapped)).some((m) => m.includes("out of order"))).toBe(true);
    expect(problemsOf(entry({}, BODY.replace("## The fix", "## Fix")))).toContain('body is missing the heading "## The fix"');
  });

  it("keeps the body near 150 words", () => {
    const short = "## What went wrong\n\nShort.\n\n## How to spot it\n\nShort.\n\n## The fix\n\nShort.\n";
    expect(problemsOf(entry({}, short)).some((m) => m.startsWith("body has"))).toBe(true);
    expect(countWords(BODY)).toBeGreaterThan(60);
  });

  describe("hard-rule safety net", () => {
    const cases: [string, string][] = [
      ["a Supabase key", "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.abc"],
      ["a Stripe key", "sk_live_abcdefghijklmnop"],
      ["a webhook secret", "whsec_abcdefghijklmnop"],
      ["an AWS key", "AKIAABCDEFGHIJKLMNOP"],
      ["a Supabase project host", "abcdefghijklmnopqrst.supabase.co"],
      ["a Firebase host", "some-app-1234.firebaseio.com"],
      ["a deployed app host", "my-shop.lovable.app"],
      ["an email address", "someone@company.io"],
    ];
    for (const [label, value] of cases) {
      it(`refuses ${label} in the body`, () => {
        const body = BODY.replace("Nothing in the app's", `See ${value}. Nothing in the app's`);
        expect(problemsOf(entry({}, body)).some((m) => m.startsWith("contains what looks like"))).toBe(true);
      });
    }

    it("refuses a key in the front matter too", () => {
      expect(problemsOf(entry({ impact: "the key sk_live_abcdefghijklmnop" })).some((m) => m.startsWith("contains what looks like"))).toBe(true);
    });

    it("allows documentation links in the body and refuses others", () => {
      const docs = BODY.replace("## The fix\n", "## The fix\n\nSee https://supabase.com/docs/guides/database/postgres/row-level-security.\n");
      expect(problemsOf(entry({}, docs))).toEqual([]);
      const app = BODY.replace("## The fix\n", "## The fix\n\nSee https://shop.someapp.io/api/orders.\n");
      expect(problemsOf(entry({}, app))).toContain("links to shop.someapp.io; the body may only link to documentation, not to an affected app");
    });

    it("refuses request commands", () => {
      const body = BODY.replace("## The fix\n", "## The fix\n\n```sh\ncurl https://example.com/rest/v1/orders\n```\n");
      expect(problemsOf(entry({}, body))).toContain("contains a request command; entries describe the mistake, never a request sequence");
    });
  });

  it("the template has every field, and fails only on its placeholder links", () => {
    const template = readFileSync("entries/_TEMPLATE.md", "utf8");
    const msgs = validateEntry("entries/BB-000-template.md", template, TODAY).problems.map((p) => p.message);
    const rest = msgs.filter((m) => !m.includes("example.com placeholder") && !m.startsWith("body has"));
    expect(rest).toEqual([]);
  });
});

describe("validateSet", () => {
  const make = (id: string, check: Entry["check"]): Entry => ({
    id,
    title: "t",
    check,
    stack: ["supabase"],
    disclosed: "2025-01-01",
    fixed: "2025-01-02",
    disclosure: "https://a.example.org/",
    fixEvidence: "https://b.example.org/",
    impact: "x",
    body: "",
    file: `entries/${id}-x.md`,
  });

  it("finds duplicate ids", () => {
    const msgs = validateSet([make("BB-001", "open-cors"), make("BB-001", "open-cors")]).map((p) => p.message);
    expect(msgs[0]).toMatch(/already used/);
  });

  it("for launch, needs 2 entries per check and a minimum count", () => {
    const msgs = validateSet([make("BB-001", "open-cors")], { requireCoverage: true, minEntries: 25 }).map((p) => p.message);
    expect(msgs).toContain("1 entries; launch needs at least 25");
    expect(msgs.filter((m) => m.includes("every check needs at least 2"))).toHaveLength(7);
  });
});

describe("the README cases table", () => {
  it("is rebuilt from the entries, count included", async () => {
    const { withReadmeCases, CASES_START, CASES_END } = await import("../scripts/build-index.js");
    const readme = `Intro\n\n**3 real cases behind 7 checks.**\n\n${CASES_START}\nold\n${CASES_END}\n`;
    const entry = { id: "BB-001", check: "open-cors", title: "t", stack: ["x"], disclosed: "2025-01-01", fixed: "2025-01-02" };
    const out = withReadmeCases(readme, [entry] as never);
    expect(out).toContain("**1 real cases behind");
    expect(out).toContain("[1](INDEX.md#cors-allows-any-origin-with-credentials)");
    expect(out).not.toContain("\nold\n");
    expect(withReadmeCases("no markers", [])).toBeNull();
  });
});
