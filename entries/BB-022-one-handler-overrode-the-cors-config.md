---
id: BB-022
title: One handler set Access-Control-Allow-Origin to * and overrode the server's CORS config
check: open-cors
stack: [flowise, express]
disclosed: 2026-05-20
fixed: 2026-04-14
disclosure: https://osv.dev/vulnerability/GHSA-m837-xvxr-vqwg
fix_evidence: https://www.npmjs.com/package/flowise/v/3.1.2
impact: Any website could make the server run text-to-speech with the owner's stored provider credentials (CVE-2026-56277, fixed in 3.1.2)
---
## What went wrong

An AI workflow builder had a careful CORS setup at the server level, but its text-to-speech handler wrote `Access-Control-Allow-Origin: *` into its own response. That one line replaced the server's rules for that endpoint, so any website could call it from a visitor's browser and spend the owner's stored speech-provider credentials. Version 3.1.2 removed the hand-written header and let the shared middleware decide.

## How to spot it

Search your code for `Access-Control-Allow-Origin` outside your CORS middleware. A header set by hand inside a route quietly wins over the global config. Breach Book's CORS check reports a hand-set header when it comes with credentials; a bare `*` on one route needs a search like this one.

## The fix

Keep CORS in one place and delete per-route headers.

```js
app.use(cors({ origin: ["https://app.example.com"] }));
// and no res.setHeader("Access-Control-Allow-Origin", ...) inside handlers
```
