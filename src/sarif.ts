import { CHECKS, type CheckId } from "./checks.js";
import { checkPageUrl, type PlaybookLink } from "./playbook.js";
import type { Finding } from "./scan/types.js";

/**
 * SARIF 2.1.0 output for GitHub code scanning and other tools.
 *
 * Only repo findings go in: code scanning needs a file to point at, and a URL
 * finding has none. Nothing in the log is a secret's value or row data, because
 * findings never carry either.
 */

export interface SarifLog {
  $schema: string;
  version: "2.1.0";
  runs: unknown[];
}

const LEVEL = { high: "error", medium: "warning" } as const;
/** GitHub's security-severity score: 7.0+ shows as high, 4.0-6.9 as medium. */
const SECURITY_SEVERITY = { high: "8.0", medium: "5.0" } as const;

export interface SarifOptions {
  /**
   * Folder that finding paths are relative to, as seen from the repository root
   * (for example "apps/web"). Code scanning needs paths from the root.
   */
  pathPrefix?: string;
}

export function toSarif(findings: Finding[], playbook: Map<string, PlaybookLink[]>, version: string, options: SarifOptions = {}): SarifLog {
  const prefix = (options.pathPrefix ?? "").replace(/\\/g, "/").replace(/^\.(?:\/|$)/, "").replace(/\/+$/, "");
  const rules = CHECKS.map((c) => {
    const cases = playbook.get(c.id) ?? [];
    const caseLines = cases.slice(0, 5).map((l) => `- [${l.id}: ${l.title}](${l.url})`);
    return {
      id: c.id,
      name: c.id.split("-").map((w) => w[0]!.toUpperCase() + w.slice(1)).join(""),
      shortDescription: { text: c.title },
      fullDescription: { text: c.catches },
      helpUri: checkPageUrl(c.id),
      help: {
        text: `${c.catches}. See ${checkPageUrl(c.id)}`,
        markdown: [`${c.catches}.`, "", `[How this check works and how to fix it](${checkPageUrl(c.id)})`, ...(caseLines.length ? ["", "Real cases, all disclosed and fixed:", ...caseLines] : [])].join("\n"),
      },
      defaultConfiguration: { level: LEVEL[c.severity] },
      properties: { tags: ["security"], "security-severity": SECURITY_SEVERITY[c.severity], precision: "medium" },
    };
  });
  const ruleIndex = new Map<CheckId, number>(CHECKS.map((c, i) => [c.id, i]));

  const results = findings
    .filter((f) => f.source === "repo")
    .map((f) => ({
      ruleId: f.check,
      ruleIndex: ruleIndex.get(f.check),
      level: LEVEL[f.severity],
      message: { text: `${f.message} Fix: ${f.fix}` },
      locations: [
        {
          physicalLocation: {
            artifactLocation: { uri: prefix ? `${prefix}/${f.location}` : f.location, uriBaseId: "%SRCROOT%" },
            ...(f.line ? { region: { startLine: f.line } } : {}),
          },
        },
      ],
    }));

  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "Breach Book",
            informationUri: "https://github.com/ADHILSHA/breach-book",
            semanticVersion: version,
            rules,
          },
        },
        results,
      },
    ],
  };
}
