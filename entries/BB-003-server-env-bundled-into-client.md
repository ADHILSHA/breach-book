---
id: BB-003
title: Private environment variables could be built into the browser bundle through one special file
check: secret-in-bundle
stack: [sveltekit]
disclosed: 2026-10-29
fixed: 2026-10-29
disclosure: https://github.com/sveltejs/kit/security/advisories/GHSA-m9j8-jcmv-hp69
fix_evidence: https://advisories.gitlab.com/npm/@sveltejs/kit/CVE-2026-128118/
impact: Server-only environment values imported in the params file could end up in JavaScript sent to every visitor (fixed in 3.1.1)
---
## What went wrong

SvelteKit refuses to build when client code imports a server-only module such as `$env/static/private`. That guard did not cover imports reached from `src/params.js`, a file whose code also runs in the browser. An app that read a private variable there could have the value written straight into the client bundle, and the build would pass without a warning. SvelteKit 3.1.1 extended the guard to that file.

## How to spot it

Check that you run SvelteKit 3.1.1 or later. Then search every file that runs in the browser, including the params file and anything it imports, for `$env/static/private` and `$env/dynamic/private`. Breach Book's secret check also looks for keys and secret names in client-side files.

## The fix

Upgrade, and keep secrets in server files such as `+page.server.js` or `+server.js`.

```js
// src/routes/orders/+page.server.js
import { PAYMENTS_SECRET_KEY } from "$env/static/private";
```
