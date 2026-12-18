import { CHECKS, type CheckId } from "../checks.js";
import type { Finding } from "./types.js";

export function finding(check: CheckId, fields: Omit<Finding, "check" | "severity" | "source"> & { source?: Finding["source"] }): Finding {
  const info = CHECKS.find((c) => c.id === check)!;
  return { check, severity: info.severity, source: fields.source ?? "repo", ...fields };
}
