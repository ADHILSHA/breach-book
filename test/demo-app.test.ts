import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHECK_IDS } from "../src/checks.js";

const DEMO = "fixtures/demo-app";

// The demo app is the scanner's fixture: every check must have exactly one planted
// mistake, in the file the demo app's README names.
describe("demo app fixture", () => {
  const readme = readFileSync(join(DEMO, "README.md"), "utf8");
  const rows = [...readme.matchAll(/^\| `([a-z-]+)` \| `([^`]+)`/gm)].map((m) => ({ check: m[1]!, file: m[2]! }));

  it("lists each of the 7 checks once", () => {
    expect(rows.map((r) => r.check).sort()).toEqual([...CHECK_IDS].sort());
  });

  for (const check of CHECK_IDS) {
    it(`plants ${check} where the README says`, () => {
      const row = rows.find((r) => r.check === check);
      expect(row).toBeDefined();
      const source = readFileSync(join(DEMO, row!.file), "utf8");
      expect(source).toContain(`PLANTED: ${check}.`);
    });
  }

  it("contains no real-looking keys", () => {
    for (const file of [".env.example", "app/admin/page.tsx", "lib/supabase-admin.ts"]) {
      const source = readFileSync(join(DEMO, file), "utf8");
      expect(source).not.toMatch(/eyJ[A-Za-z0-9_-]{8,}\.|sk_(live|test)_|whsec_[A-Za-z0-9]|\.supabase\.co/);
    }
  });
});
