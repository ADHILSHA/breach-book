/**
 * Small text helpers shared by the checks. Comments are blanked out (kept as
 * spaces, newlines kept) before a check reads code, so a commented-out line is
 * never flagged and a comment never makes code look safe or unsafe.
 */

/** Blank out // and /* *\/ comments in JavaScript, TypeScript and Firebase rules, keeping strings and line numbers. */
export function stripJsComments(src: string): string {
  let out = "";
  let i = 0;
  const n = src.length;
  // Stack of open template literals; each holds the brace depth inside its current ${ }.
  const templates: number[] = [];
  while (i < n) {
    const c = src[i]!;
    const next = src[i + 1];
    const inTemplateExpr = templates.length > 0;
    if (c === "/" && next === "/") {
      while (i < n && src[i] !== "\n") {
        out += " ";
        i++;
      }
      continue;
    }
    if (c === "/" && next === "*") {
      out += "  ";
      i += 2;
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) {
        out += src[i] === "\n" ? "\n" : " ";
        i++;
      }
      if (i < n) {
        out += "  ";
        i += 2;
      }
      continue;
    }
    if (c === '"' || c === "'") {
      out += c;
      i++;
      while (i < n && src[i] !== c && src[i] !== "\n") {
        if (src[i] === "\\" && i + 1 < n) {
          out += src[i]! + src[i + 1]!;
          i += 2;
          continue;
        }
        out += src[i];
        i++;
      }
      if (i < n && src[i] === c) {
        out += c;
        i++;
      }
      continue;
    }
    if (c === "`") {
      out += c;
      i++;
      i = readTemplate(src, i, (s) => (out += s), templates);
      continue;
    }
    if (inTemplateExpr && c === "{") templates[templates.length - 1]!++;
    if (inTemplateExpr && c === "}") {
      if (templates[templates.length - 1] === 0) {
        // End of ${ }: back inside the template string.
        templates.pop();
        out += c;
        i++;
        i = readTemplate(src, i, (s) => (out += s), templates);
        continue;
      }
      templates[templates.length - 1]!--;
    }
    out += c;
    i++;
  }
  return out;
}

/** Copy template-literal text until its closing backtick or the start of a ${ } expression. */
function readTemplate(src: string, start: number, emit: (s: string) => void, templates: number[]): number {
  let i = start;
  while (i < src.length) {
    const c = src[i]!;
    if (c === "\\" && i + 1 < src.length) {
      emit(c + src[i + 1]!);
      i += 2;
      continue;
    }
    if (c === "`") {
      emit(c);
      return i + 1;
    }
    if (c === "$" && src[i + 1] === "{") {
      emit("${");
      templates.push(0);
      return i + 2;
    }
    emit(c);
    i++;
  }
  return i;
}

/** Blank out -- and /* *\/ comments in SQL, keeping quoted strings and line numbers. */
export function stripSqlComments(src: string): string {
  let out = "";
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i]!;
    const next = src[i + 1];
    if (c === "-" && next === "-") {
      while (i < n && src[i] !== "\n") {
        out += " ";
        i++;
      }
      continue;
    }
    if (c === "/" && next === "*") {
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) {
        out += src[i] === "\n" ? "\n" : " ";
        i++;
      }
      if (i < n) {
        out += "  ";
        i += 2;
      }
      continue;
    }
    if (c === "'") {
      out += c;
      i++;
      while (i < n) {
        if (src[i] === "'" && src[i + 1] === "'") {
          out += "''";
          i += 2;
          continue;
        }
        out += src[i];
        if (src[i] === "'") {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

/** Blank out # comment lines in .env files and TOML. Only whole-line and trailing comments outside quotes. */
export function stripHashComments(src: string): string {
  return src
    .split("\n")
    .map((line) => {
      let quote: string | null = null;
      for (let i = 0; i < line.length; i++) {
        const c = line[i]!;
        if (quote) {
          if (c === quote) quote = null;
        } else if (c === '"' || c === "'") quote = c;
        else if (c === "#") return line.slice(0, i) + " ".repeat(line.length - i);
      }
      return line;
    })
    .join("\n");
}

/** 1-based line number of a character offset. */
export function lineAt(text: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i++) if (text[i] === "\n") line++;
  return line;
}

const JS_EXT = /\.(?:[cm]?[jt]sx?)$/;
export function isJsLike(path: string): boolean {
  return JS_EXT.test(path) && !path.endsWith(".d.ts");
}

/** True when a JS or TS file starts with a "use client" directive (Next.js client component). */
export function hasUseClient(code: string): boolean {
  return /^\s*(?:(['"])use strict\1;?\s*)?(['"])use client\2/.test(code);
}

/**
 * Keep a secret recognisable without printing it: the first few characters,
 * then its length. Used for every value the scanner finds.
 */
export function maskSecret(value: string): string {
  const head = value.slice(0, Math.min(6, Math.floor(value.length / 4)));
  return `${head}… (${value.length} characters, hidden)`;
}
