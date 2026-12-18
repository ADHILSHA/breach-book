---
id: BB-016
title: A Stripe webhook helper parsed events without checking the signature
check: unsigned-webhook
stack: [cloudflare-workers, stripe]
disclosed: 2021-05-28
fixed: 2021-05-24
disclosure: https://osv.dev/vulnerability/GHSA-4g53-vp7q-gfjv
fix_evidence: https://www.npmjs.com/package/@worker-tools/stripe-webhook/v/1.1.4
impact: Apps that used the helper accepted any request to their webhook address as a real Stripe event (fixed in 1.1.4)
---
## What went wrong

A small library for handling Stripe webhooks in Cloudflare Workers had a function that was meant to build a verified event from the request. It read the body and returned an event, but it never compared the `Stripe-Signature` header with the signing secret. Apps that trusted the helper believed their events were verified when nothing had been checked. Version 1.1.4 added the verification.

## How to spot it

Find the code that turns a webhook request into an event, including any helper package you call for it. Read what the helper actually does, or check its advisories, rather than trusting its name. Breach Book's webhook check looks for a verify call in each payment webhook handler.

## The fix

Upgrade the helper, or call Stripe's own verification on the raw body.

```ts
const event = await stripe.webhooks.constructEventAsync(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
```

Stripe's guide: https://docs.stripe.com/webhooks#verify-events
