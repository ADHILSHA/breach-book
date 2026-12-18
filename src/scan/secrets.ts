/**
 * Patterns for keys that must never reach a browser. Shared by the repo check
 * (literals in client code) and the URL check (the public JavaScript bundle).
 * Only the kind of key and a masked form are ever reported.
 */

export interface SecretMatch {
  kind: string;
  value: string;
  index: number;
}

const LITERAL_PATTERNS: { kind: string; pattern: RegExp }[] = [
  { kind: "Supabase secret key", pattern: /\bsb_secret_[A-Za-z0-9_-]{20,}/g },
  { kind: "Stripe secret key", pattern: /\b[sr]k_live_[A-Za-z0-9]{16,}/g },
  { kind: "Stripe test secret key", pattern: /\b[sr]k_test_[A-Za-z0-9]{16,}/g },
  { kind: "Stripe webhook signing secret", pattern: /\bwhsec_[A-Za-z0-9]{20,}/g },
  { kind: "Anthropic API key", pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}/g },
  { kind: "OpenAI API key", pattern: /\bsk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{32,}/g },
  { kind: "AWS secret access key", pattern: /\baws_?secret_?access_?key["'\s:=]+[A-Za-z0-9/+]{40}\b/gi },
  { kind: "Private key", pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
];

const JWT = /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;

/** Decode a JWT's payload without checking it. Returns null when it isn't one. */
export function jwtPayload(token: string): Record<string, unknown> | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const json = Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    const value: unknown = JSON.parse(json);
    return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Every secret-looking literal in text. A Supabase JWT counts only when its role is service_role. */
export function findSecretLiterals(text: string): SecretMatch[] {
  const found: SecretMatch[] = [];
  for (const { kind, pattern } of LITERAL_PATTERNS) {
    for (const m of text.matchAll(pattern)) found.push({ kind, value: m[0], index: m.index });
  }
  for (const m of text.matchAll(JWT)) {
    const payload = jwtPayload(m[0]);
    if (payload?.role === "service_role") found.push({ kind: "Supabase service-role key", value: m[0], index: m.index });
  }
  // The OpenAI pattern also matches inside an Anthropic key; keep the more specific one.
  return found
    .filter((a) => !found.some((b) => b !== a && b.index <= a.index && b.index + b.value.length >= a.index + a.value.length && b.value.length > a.value.length))
    .sort((a, b) => a.index - b.index);
}

/** Prefixes that make a bundler copy an environment variable into browser code. */
export const PUBLIC_ENV_PREFIXES = ["NEXT_PUBLIC_", "VITE_", "REACT_APP_", "EXPO_PUBLIC_", "NUXT_PUBLIC_", "PUBLIC_", "GATSBY_", "VUE_APP_"];

/** Words in a variable name that mean the value is a secret. Public-by-design keys (anon, publishable, Firebase web config) don't match. */
const SECRET_NAME = /SERVICE_?ROLE|SERVICE_KEY|SECRET|PRIVATE|PASSWORD|PASSWD|DATABASE_URL|DB_URL|ADMIN_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY|SK_LIVE|SK_TEST/;
const PUBLIC_NAME = /PUBLISHABLE|ANON_KEY|_PK_|PUBLIC_KEY$/;

export function publicPrefix(name: string): string | null {
  return PUBLIC_ENV_PREFIXES.find((p) => name.startsWith(p)) ?? null;
}

export function isSecretName(name: string): boolean {
  const prefix = publicPrefix(name);
  const rest = prefix ? name.slice(prefix.length) : name;
  return SECRET_NAME.test(rest) && !PUBLIC_NAME.test(rest);
}
