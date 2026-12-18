---
id: BB-013
title: A Stripe webhook guard compared against a signature it made itself instead of Stripe's
check: unsigned-webhook
stack: [tooljet, nestjs, stripe]
disclosed: 2026-11-25
fixed: 2026-11-06
disclosure: https://osv.dev/vulnerability/GHSA-h6rr-pv45-9pv8
fix_evidence: https://www.vulncheck.com/advisories/tooljet-3.16.0-before-3.20.256-stripe-webhook-signature-verification-bypass
impact: Subscriptions, licences, plan changes and AI credits could be granted without payment (CVE-2026-137059, fixed in 3.20.256)
---
## What went wrong

A low-code platform for internal tools had a guard in front of its Stripe webhook route. The guard looked like a signature check, but it built the signature it compared against from the request itself instead of reading the `Stripe-Signature` header that Stripe sends. The check therefore always agreed with itself. Billing events that grant plans, licences and credits were trusted without proof they came from Stripe. Version 3.20.256 replaced the guard with Stripe's own verification.

## How to spot it

Read your webhook verification code, not just its name. The signature you compare against must come from the request header, and the expected one must be computed with the secret from your Stripe dashboard. Hand-written comparisons are where this goes wrong. Breach Book's webhook check reports handlers with no recognised verify call.

## The fix

Use the provider's library instead of your own comparison.

```ts
const event = stripe.webhooks.constructEvent(
  req.rawBody,
  req.headers["stripe-signature"],
  process.env.STRIPE_WEBHOOK_SECRET,
);
```

Stripe's guide: https://docs.stripe.com/webhooks#verify-events
