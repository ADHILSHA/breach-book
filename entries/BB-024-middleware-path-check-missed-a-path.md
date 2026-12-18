---
id: BB-024
title: Path-based checks in middleware could be skipped for some paths
check: unauthed-route
stack: [nextjs]
disclosed: 2024-12-17
fixed: 2024-10-08
disclosure: https://advisories.gitlab.com/npm/next/CVE-2024-51479/
fix_evidence: https://www.npmjs.com/package/next/v/14.2.15
impact: Pages directly under the app's root that relied on a middleware path check for access control could be reached without it (CVE-2024-51479, fixed in 14.2.15)
---
## What went wrong

Many apps decide who may see a page by reading the request path in middleware and redirecting anyone not signed in. A flaw in how the framework matched some paths meant that check could be bypassed for pages directly under the root. Apps whose pages assumed middleware had already checked the user were left with no check for those pages. Version 14.2.15 fixed the matching. This is the second time in this playbook that a middleware-only check failed; see BB-011.

## How to spot it

Check your framework version, then read your middleware's path rules and list the pages they are meant to protect. For each one, look for a session check inside the page or its data loader too. Breach Book's route check treats middleware as covering a route, so read these yourself.

## The fix

Upgrade, and check the session where private data is loaded.

```ts
const session = await auth();
if (!session) redirect("/login");
```

Next.js guide: https://nextjs.org/docs/app/guides/authentication
