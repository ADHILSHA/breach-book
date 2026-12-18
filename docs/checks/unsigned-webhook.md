# unsigned-webhook

**Severity:** high

A payment provider calls your webhook to say a payment went through. Anyone can call the same URL. Without checking the provider's signature, the handler can't tell a real event from a made-up one.

## What the repo scan reads

Webhook handlers (a `webhook` path in Next.js, Express, Hono, Firebase or Netlify functions) for Stripe, Lemon Squeezy, Paddle, Razorpay, PayPal or Polar that read the request body and never call the provider's verification, such as `stripe.webhooks.constructEvent`.

## What it can't see

Verification done in a helper in another file under an unusual name. There is no URL mode for this check.

## The fix

```ts
const body = await request.text();
const signature = request.headers.get("stripe-signature") ?? "";
let event;
try {
  event = stripe.webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET!);
} catch {
  return new Response("Bad signature", { status: 400 });
}
```

Stripe's guide: https://docs.stripe.com/webhooks#verify-events
