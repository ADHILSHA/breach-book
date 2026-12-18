---
id: BB-018
title: A GitHub webhook trigger started workflows without checking the HMAC signature
check: unsigned-webhook
stack: [n8n, github]
disclosed: 2026-02-26
fixed: 2026-01-15
disclosure: https://osv.dev/vulnerability/GHSA-mqpr-49jj-32rc
fix_evidence: https://advisories.gitlab.com/npm/n8n/GHSA-mqpr-49jj-32rc/
impact: Workflows started by GitHub events could run on requests that did not come from GitHub (CVE-2026-56357, fixed in 1.123.15 and 2.5.0)
---
## What went wrong

A workflow automation tool had a trigger that starts a workflow when GitHub sends a webhook. GitHub signs every delivery with an HMAC-SHA256 signature in the `X-Hub-Signature-256` header, but the trigger never checked it. Any request that reached the webhook address was treated as a real GitHub event, so workflows that deploy, comment or open issues could run on data GitHub never sent. Versions 1.123.15 and 2.5.0 added the check.

## How to spot it

Find every endpoint that receives events from another service and ask how it knows the sender. A secret URL is not proof. Look for an HMAC comparison against the provider's signature header, done on the raw body before parsing.

## The fix

Compute the HMAC over the raw body with your webhook secret and compare it in constant time.

```ts
const expected = "sha256=" + createHmac("sha256", process.env.GITHUB_WEBHOOK_SECRET!).update(rawBody).digest("hex");
const ok = signature.length === expected.length && timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
if (!ok) return new Response("Invalid signature", { status: 401 });
```
