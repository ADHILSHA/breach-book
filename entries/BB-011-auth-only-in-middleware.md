---
id: BB-011
title: Apps that checked sign-in only in middleware were exposed when middleware could be skipped
check: unauthed-route
stack: [nextjs]
disclosed: 2025-03-21
fixed: 2025-03-18
disclosure: https://github.com/vercel/next.js/security/advisories/GHSA-f82v-jwr5-mffw
fix_evidence: https://vercel.com/blog/postmortem-on-next-js-middleware-bypass
impact: Self-hosted Next.js apps that relied on middleware alone for authorization could have protected pages and routes reached without signing in (CVE-2025-29927)
---
## What went wrong

Many Next.js apps checked sign-in in `middleware.ts` (called `proxy.ts` from Next.js 16) and nowhere else. A flaw in how Next.js handled internal requests let some requests skip middleware entirely on self-hosted apps. For an app whose pages and API routes trusted that middleware had already run, that meant no check at all. Apps that also checked the session inside each route were not exposed. Next.js 15.2.3 and 14.2.25 fixed the flaw.

## How to spot it

Check your Next.js version first. Then open each route handler and server action that reads or changes private data, and look for a session check inside it. If the only check lives in middleware, one bug or one wrong matcher removes it. Breach Book's route check treats routes behind an auth middleware as covered, so read these handlers yourself.

## The fix

Upgrade, and check the session where the data is read, not only at the edge.

```ts
export async function GET() {
  const session = await auth();
  if (!session) return new Response("Unauthorized", { status: 401 });
}
```

Next.js guide: https://nextjs.org/docs/app/guides/authentication
