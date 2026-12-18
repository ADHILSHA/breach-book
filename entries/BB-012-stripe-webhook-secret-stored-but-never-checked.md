---
id: BB-012
title: A Stripe webhook trigger stored its signing secret but never checked the signature
check: unsigned-webhook
stack: [n8n, stripe]
disclosed: 2026-01-07
fixed: 2026-01-02
disclosure: https://advisories.gitlab.com/npm/n8n/CVE-2026-21894/
fix_evidence: https://osv.dev/vulnerability/GHSA-jf52-3f2h-h9j5
impact: Workflows started by Stripe events could be started by requests that did not come from Stripe (fixed in 2.2.2)
---
## What went wrong

A workflow automation tool had a trigger that starts a workflow when Stripe sends an event. The trigger saved the webhook signing secret when it was set up, but the code that received events never used it to verify the `Stripe-Signature` header. Every request to the webhook address was accepted as a real Stripe event, so workflows that refund, fulfil or email could run on events nobody at Stripe sent. Version 2.2.2 added the check.

## How to spot it

Open each webhook handler for a payment provider. Look for the provider's verify call, such as Stripe's `constructEvent`, and check that it runs on the raw body before anything else. A stored secret that nothing reads is a warning sign. Breach Book's webhook check reports handlers with no verify call.

## The fix

Verify the signature with the raw body, and reject the request when it fails.

```ts
const event = stripe.webhooks.constructEvent(rawBody, signature, process.env.STRIPE_WEBHOOK_SECRET);
```

Stripe's guide: https://docs.stripe.com/webhooks#verify-events
