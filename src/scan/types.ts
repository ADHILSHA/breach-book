import type { CheckId, Severity } from "../checks.js";

/** One file the scanner reads. Paths are relative to the scanned folder and use forward slashes. */
export interface SourceFile {
  path: string;
  text: string;
}

/** One mistake the scanner found. Never carries a secret's value or any row data. */
export interface Finding {
  check: CheckId;
  severity: Severity;
  /** Relative file path for a repo finding, or the URL that was checked for a URL finding. */
  location: string;
  /** 1-based line, when the finding points at a line. */
  line?: number;
  /** One plain sentence on what is wrong here. */
  message: string;
  /** One plain sentence on how to fix it. */
  fix: string;
  /** "repo" for a finding in code, "url" for one from the read-only URL scan. */
  source: "repo" | "url";
}

/** A repo check reads the project's files and returns findings. It never touches the network. */
export type RepoCheck = (project: Project) => Finding[];

/** The scanned project: every file the walker read, plus helpers the checks share. */
export interface Project {
  files: SourceFile[];
  /** Files whose path matches, in path order. */
  find(test: (path: string) => boolean): SourceFile[];
}
