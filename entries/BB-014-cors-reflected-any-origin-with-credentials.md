---
id: BB-014
title: A CORS middleware echoed any origin back when credentials were allowed
check: open-cors
stack: [hono]
disclosed: 2026-06-16
fixed: 2026-06-09
disclosure: https://osv.dev/GHSA-88fw-hqm2-52qc
fix_evidence: https://newreleases.io/project/npm/hono/release/4.12.25
impact: Apps that turned on credentials without listing origins let any website read signed-in users' responses (CVE-2026-54290, fixed in 4.12.25)
---
## What went wrong

A popular web framework's CORS middleware, when `credentials: true` was set and no `origin` was given, copied the requesting site's origin into `Access-Control-Allow-Origin`. Browsers treat that as permission for that site to send the user's cookies and read the reply. So an app that only meant to allow credentials effectively allowed every website on the internet to read its signed-in responses. Version 4.12.25 stopped echoing the origin in that case.

## How to spot it

Find every place you configure CORS. If credentials are allowed, there must be an explicit list of trusted origins. Reflecting the request's `Origin` header, or using `*`, alongside credentials is the mistake. Breach Book's CORS check reports these setups.

## The fix

Name the origins you trust.

```ts
app.use("/api/*", cors({
  origin: ["https://app.example.com"],
  credentials: true,
}));
```

MDN's guide: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS
