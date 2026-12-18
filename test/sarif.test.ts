import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHECKS } from "../src/checks.js";
import { main, parseArgs } from "../src/cli.js";
import { loadPlaybook } from "../src/playbook.js";
import { toSarif } from "../src/sarif.js";
import { readProject } from "../src/scan/files.js";
import { scanProject } from "../src/scan/index.js";
import type { Finding } from "../src/scan/types.js";

async function quiet<T>(fn: () => Promise<T>): Promise<T> {
  const log = console.log;
  const err = console.error;
  console.log = () => {};
  console.error = () => {};
  try {
    return await fn();
  } finally {
    console.log = log;
    console.error = err;
  }
}

type Run = { tool: { driver: { rules: { id: string; helpUri: string; properties: Record<string, string> }[] } }; results: Record<string, unknown>[] };

describe("SARIF output", () => {
  it("has a rule per check and a result per demo-app finding, pointing at files", async () => {
    const findings = scanProject(await readProject("fixtures/demo-app"));
    const log = toSarif(findings, await loadPlaybook(), "1.2.3");
    expect(log.version).toBe("2.1.0");
    const run = log.runs[0] as Run;
    expect(run.tool.driver.rules.map((r) => r.id)).toEqual(CHECKS.map((c) => c.id));
    for (const r of run.tool.driver.rules) {
      expect(r.helpUri).toMatch(/^https:\/\/github\.com\/ADHILSHA\/breach-book\/blob\/main\/docs\/checks\//);
      expect(Number(r.properties["security-severity"])).toBeGreaterThan(0);
    }
    expect(run.results).toHaveLength(7);
    for (const result of run.results) {
      const loc = (result.locations as { physicalLocation: { artifactLocation: { uri: string }; region?: { startLine: number } } }[])[0]!;
      expect(loc.physicalLocation.artifactLocation.uri).not.toMatch(/^\/|^https?:/);
      expect(loc.physicalLocation.region?.startLine).toBeGreaterThan(0);
    }
    expect(run.results.filter((r) => r.level === "error")).toHaveLength(5);
    expect(run.results.filter((r) => r.level === "warning")).toHaveLength(2);
  });

  it("leaves out findings from the URL scan, which have no file to point at", () => {
    const f: Finding = { check: "open-cors", severity: "medium", location: "https://app.example.com/", message: "m", fix: "f", source: "url" };
    expect((toSarif([f], new Map(), "0.0.0").runs[0] as Run).results).toEqual([]);
  });

  it("writes the file named by --sarif and fails only at the --fail-on level", async () => {
    const dir = await mkdtemp(join(tmpdir(), "bb-sarif-"));
    try {
      const out = join(dir, "out.sarif");
      expect(await quiet(() => main(["scan", "fixtures/demo-app", "--sarif", out]))).toBe(1);
      const written = JSON.parse(await readFile(out, "utf8")) as { runs: Run[] };
      expect(written.runs[0]!.results).toHaveLength(7);
      for (const r of written.runs[0]!.results) {
        const uri = (r.locations as { physicalLocation: { artifactLocation: { uri: string } } }[])[0]!.physicalLocation.artifactLocation.uri;
        expect(uri.startsWith("fixtures/demo-app/")).toBe(true);
      }
      expect(await quiet(() => main(["scan", "fixtures/demo-app", "--fail-on", "none"]))).toBe(0);
      expect(await quiet(() => main(["scan", "fixtures/demo-app", "--only", "open-cors"]))).toBe(0);
      expect(await quiet(() => main(["scan", "fixtures/demo-app", "--only", "open-cors", "--fail-on", "medium"]))).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("rejects an unknown --fail-on level", () => {
    expect(parseArgs(["scan", "--fail-on", "low"])).toMatch(/--fail-on must be high, medium or none/);
  });
});
