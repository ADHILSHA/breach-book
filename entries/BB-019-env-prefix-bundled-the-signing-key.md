---
id: BB-019
title: A recommended env prefix bundled an app's update signing key into its frontend
check: secret-in-bundle
stack: [tauri, vite]
disclosed: 2023-10-19
fixed: 2023-10-19
disclosure: https://osv.dev/vulnerability/CVE-2023-46115
fix_evidence: https://advisories.gitlab.com/npm/@tauri-apps/cli/CVE-2023-46115/
impact: Released desktop apps could carry the private key and password used to sign their own updates (CVE-2023-46115, fixed in Tauri 1.5.6 and 2.0.0-alpha.16)
---
## What went wrong

A desktop app framework's Vite guide told developers to set `envPrefix: ['VITE_', 'TAURI_']`. Vite copies every environment variable with a listed prefix into the frontend bundle, and the framework's own updater keys were named `TAURI_PRIVATE_KEY` and `TAURI_KEY_PASSWORD`. Apps that followed the guide shipped their update signing key inside the app. The guide and the tooling were changed, and affected developers were told to make a new signing key.

## How to spot it

Read the `envPrefix` in your Vite config, or the public prefix of your framework, and list every variable that matches it in your build environment. Anything secret with that prefix ends up in the bundle. Breach Book's bundle check knows the usual public prefixes such as `VITE_`, but not one you add yourself, so read that list by hand.

## The fix

Expose only the prefix meant for public values, and rotate any key that was bundled.

```ts
// vite.config.ts
export default defineConfig({ envPrefix: ["VITE_"] });
```
