---
id: BB-015
title: A CMS's default CORS settings trusted every origin and allowed credentials
check: open-cors
stack: [strapi]
disclosed: 2025-10-16
fixed: 2025-07-30
disclosure: https://osv.dev/vulnerability/GHSA-9329-mxxw-qwf8
fix_evidence: https://advisories.gitlab.com/npm/@strapi/core/CVE-2025-53092/
impact: Default installations could let other websites read API responses meant for signed-in users (CVE-2025-53092, fixed in 5.20.0)
---
## What went wrong

A headless CMS shipped with CORS on by default, and its default settings reflected whatever origin made the request while also allowing credentials. Projects that never touched the CORS config therefore trusted every website with their signed-in API responses. Nobody had to make a mistake in their own code; the default was the mistake. Version 5.20.0 changed the defaults.

## How to spot it

Check your CMS or framework version and read its CORS config, including the defaults you never changed. Look at a response from your own API with a test origin: if it comes back in `Access-Control-Allow-Origin` together with `Access-Control-Allow-Credentials: true`, it is open. Breach Book's URL mode runs this check against apps you own.

## The fix

Upgrade, and set the allowed origins yourself.

```js
// config/middlewares.js
{ name: "strapi::cors", config: { origin: ["https://admin.example.com"], credentials: true } }
```

MDN's guide: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS
