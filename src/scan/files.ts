import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import type { Project, SourceFile } from "./types.js";

/** Folders the scanner never walks into: dependencies, build output, caches and version control. */
const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  ".nuxt",
  ".svelte-kit",
  ".vercel",
  ".netlify",
  ".turbo",
  ".cache",
  ".output",
  "dist",
  "build",
  "out",
  "coverage",
  ".firebase",
  "__tests__",
  "__mocks__",
]);

/** Only these files are read. Everything else (images, lockfiles, archives) is skipped. */
const READ_EXT = /\.(?:[cm]?[jt]sx?|sql|rules|json|toml|ya?ml|vue|svelte|astro)$/;
const READ_NAMES = /^\.env(?:\.[\w.-]+)?$/;
/** Test files never ship to users, and they often hold made-up keys on purpose. */
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const SKIP_NAMES = new Set(["package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lockb", "tsconfig.json"]);
const MAX_FILE_BYTES = 1_000_000;
const MAX_FILES = 20_000;

export interface WalkOptions {
  /** Folder names to skip on top of the defaults. */
  skip?: string[];
}

/** Read every file the checks might need under root. Read-only: nothing is written or run. */
export async function readProject(root: string, options: WalkOptions = {}): Promise<Project> {
  const skip = new Set([...SKIP_DIRS, ...(options.skip ?? [])]);
  const files: SourceFile[] = [];

  async function walk(dir: string): Promise<void> {
    if (files.length >= MAX_FILES) return;
    let names: string[];
    try {
      names = (await readdir(dir)).sort();
    } catch {
      return;
    }
    for (const name of names) {
      const full = join(dir, name);
      let info;
      try {
        info = await stat(full);
      } catch {
        continue;
      }
      if (info.isDirectory()) {
        if (!skip.has(name)) await walk(full);
        continue;
      }
      if (!info.isFile() || info.size > MAX_FILE_BYTES || SKIP_NAMES.has(name) || TEST_FILE.test(name)) continue;
      if (!READ_EXT.test(name) && !READ_NAMES.test(name)) continue;
      files.push({ path: relative(root, full).split(sep).join("/"), text: await readFile(full, "utf8") });
      if (files.length >= MAX_FILES) return;
    }
  }

  await walk(root);
  return makeProject(files);
}

export function makeProject(files: SourceFile[]): Project {
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return {
    files: sorted,
    find: (test) => sorted.filter((f) => test(f.path)),
  };
}

/** Last path segment. */
export function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}
