---
id: BB-025
title: Several API routes skipped the auth check that the rest of their files used
check: unauthed-route
stack: [node]
disclosed: 2026-04-16
fixed: 2026-04-16
disclosure: https://osv.dev/vulnerability/GHSA-xfqj-r5qw-8g4j
fix_evidence: https://advisories.gitlab.com/npm/@paperclipai/server/GHSA-xfqj-r5qw-8g4j/
impact: Requests with no credentials could read run data, agent instructions and deployment details, and change some state (fixed in 2026.416.0)
---
## What went wrong

An agent orchestration server's auth middleware identified the caller but let requests with no credentials carry on, leaving each route to check access itself. Most routes did. A handful, spread across several files, did not, so they answered anyone. The gaps sat next to routes that were protected, which made them easy to miss in review. Version 2026.416.0 added the missing checks.

## How to spot it

List every route that reads or changes private data and look for an access check inside it, not only in middleware. When middleware lets anonymous requests through on purpose, every handler has to check. Breach Book's route check reads Next.js routes only, so on an Express or other Node server read the routes yourself.

## The fix

Make the safe path the default: require a user unless a route opts out by name.

```ts
router.use((req, res, next) => (req.user || PUBLIC_ROUTES.has(req.path) ? next() : res.status(401).end()));
```

OWASP's guide: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
