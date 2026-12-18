---
id: BB-021
title: A CORS middleware echoed the request's origin when no origin was configured
check: open-cors
stack: [koa]
disclosed: 2023-12-11
fixed: 2023-12-11
disclosure: https://advisories.gitlab.com/npm/@koa/cors/CVE-2023-49803/
fix_evidence: https://github.com/koajs/cors/commit/f31dac99f5355c41e7d4dd3c4a80c5f154941a11
impact: Apps using the default settings trusted every website, which undid the browser's same-origin protection (CVE-2023-49803, fixed in @koa/cors 5.0.0)
---
## What went wrong

A widely used CORS middleware for Koa took the `Origin` header of each request and sent it back as `Access-Control-Allow-Origin` whenever the app had not set an origin. Apps that added the middleware with no options therefore told browsers that every website was trusted, and with credentials turned on that included signed-in responses. Version 5.0.0 changed the default to `*`, which browsers refuse to combine with credentials.

## How to spot it

Find where your server adds CORS and check whether it sets an explicit origin. No origin, an origin of `true`, or a function that returns the incoming origin all mean the same thing. Breach Book's repo scan flags `origin: true` with credentials, and its URL mode tests your own app with a made-up origin, which also catches a default like this one.

## The fix

Upgrade, and name the origins you trust.

```js
app.use(cors({ origin: "https://app.example.com", credentials: true }));
```

MDN's guide: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS
