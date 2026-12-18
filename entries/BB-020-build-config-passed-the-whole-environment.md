---
id: BB-020
title: A default build config passed every environment variable to the client bundle
check: secret-in-bundle
stack: [rails, webpack]
disclosed: 2026-01-08
fixed: 2026-01-08
disclosure: https://osv.dev/vulnerability/GHSA-96qw-h329-v5rg
fix_evidence: https://www.npmjs.com/package/shakapacker/v/9.5.0
impact: Any server variable named in client code or a dependency could be compiled into public JavaScript, including database URLs and API tokens (fixed in shakapacker 9.5.0)
---
## What went wrong

A popular bundler setup for Rails apps had, since 2017, handed the whole `process.env` to webpack's `EnvironmentPlugin`. Whenever client code, or code inside a dependency, mentioned a variable by name, its value was written into the served JavaScript. Nobody had to make a mistake in their own config; the default allowed it. Version 9.5.0 switched to a short allowlist and asked users to rotate anything that may have been compiled in.

## How to spot it

Open your bundler config and find where environment values are passed to the client. A plugin that receives the whole environment, or a `define` built from `process.env` without a filter, is the warning sign. Breach Book's bundle check knows the usual public prefixes, so a plugin that ships the whole environment needs a look by hand.

## The fix

Pass only the names you mean to make public, and rotate anything that shipped.

```js
new webpack.EnvironmentPlugin(["NODE_ENV"]);
```
