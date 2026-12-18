import { finding } from "../finding.js";
import { isWebhookPath, routeFiles } from "../routes.js";
import { lineAt, stripJsComments } from "../text.js";
import type { Finding, Project } from "../types.js";

/**
 * unsigned-webhook: a payment webhook handler that acts on the request body
 * without checking the provider's signature, so anyone can send a fake
 * "payment succeeded" event.
 */

const PROVIDERS: { name: string; hint: RegExp; verify: RegExp }[] = [
  {
    name: "Stripe",
    hint: /\bstripe\b|checkout\.session\.|payment_intent\.|invoice\.(?:paid|payment_succeeded)|customer\.subscription\./i,
    verify: /\bconstructEvent(?:Async)?\s*\(|\bverifyHeader\s*\(|\bsignature\.verify/,
  },
  {
    name: "Lemon Squeezy",
    hint: /lemon[-_ ]?squeezy|order_created|subscription_payment_success/i,
    verify: /\bcreateHmac\s*\(|\btimingSafeEqual\s*\(|\bverifySignature\s*\(/,
  },
  {
    name: "Paddle",
    hint: /\bpaddle\b|transaction\.completed/i,
    verify: /\bwebhooks\.unmarshal\s*\(|\bisSignatureValid\s*\(|\bcreateHmac\s*\(|\btimingSafeEqual\s*\(/,
  },
  {
    name: "Razorpay",
    hint: /razorpay|payment\.captured/i,
    verify: /\bvalidateWebhookSignature\s*\(|\bcreateHmac\s*\(|\btimingSafeEqual\s*\(/,
  },
  {
    name: "PayPal",
    hint: /\bpaypal\b|PAYMENT\.CAPTURE\.COMPLETED/i,
    verify: /verify-webhook-signature|\bverifyWebhookSignature\s*\(/,
  },
  {
    name: "Polar",
    hint: /\bpolar\b|order\.paid/i,
    verify: /\bvalidateEvent\s*\(|\bWebhook\s*\(.*\)\.verify|\.verify\s*\(/,
  },
];

/** Generic signature checks any provider might use (Svix, hand-rolled HMAC). */
const GENERIC_VERIFY = /\bwebhook\.verify\s*\(|\bnew\s+Webhook\s*\(|\bverifyWebhook\s*\(|\bcreateHmac\s*\([^)]*\)[\s\S]{0,200}\btimingSafeEqual\b/;
/** An HTTP handler outside Next's folders: Express, Hono, Fastify, Firebase or Netlify functions. */
const HANDLER_SHAPE = /\b(?:app|router|server|api|hono)\.(?:post|all|route)\s*\(|\(\s*req\s*(?::[^,)]*)?,\s*res\b|\bonRequest\s*\(|\bexports\.handler\b|\bexport\s+(?:const|async\s+function|function)\s+handler\b|\bexport\s+default\s+(?:async\s+)?function/;
const READS_BODY = /\b(?:request|req)\.(?:json|text|formData|arrayBuffer)\s*\(|\breq\.body\b|\bawait\s+buffer\s*\(\s*req\s*\)|\brawBody\b/;

export function checkUnsignedWebhook(project: Project): Finding[] {
  const findings: Finding[] = [];
  const candidates = routeFiles(project).map((r) => ({ path: r.file.path, code: r.code, isRoute: true, urlPath: r.urlPath }));
  // Express-style handlers and serverless functions live outside Next's folders.
  for (const file of project.find((p) => /\.(?:[cm]?[jt]sx?)$/.test(p) && /webhook/i.test(p))) {
    if (candidates.some((c) => c.path === file.path)) continue;
    const code = stripJsComments(file.text);
    if (!HANDLER_SHAPE.test(code)) continue;
    candidates.push({ path: file.path, code, isRoute: false, urlPath: "" });
  }

  for (const c of candidates) {
    const looksLikeWebhook = isWebhookPath(c.urlPath) || /webhook/i.test(c.path);
    if (!looksLikeWebhook || !READS_BODY.test(c.code)) continue;
    const provider = PROVIDERS.find((p) => p.hint.test(c.code) || p.hint.test(c.path));
    if (!provider) continue;
    if (provider.verify.test(c.code) || GENERIC_VERIFY.test(c.code)) continue;
    const body = READS_BODY.exec(c.code)!;
    findings.push(
      finding("unsigned-webhook", {
        location: c.path,
        line: lineAt(c.code, body.index),
        message: `This ${provider.name} webhook acts on the request body without checking ${provider.name}'s signature, so anyone can post a fake payment event to it.`,
        fix:
          provider.name === "Stripe"
            ? "Read the raw body with request.text(), pass it with the Stripe-Signature header and your signing secret to stripe.webhooks.constructEvent, and return 400 if it throws."
            : `Verify ${provider.name}'s signature header against the raw body with your webhook secret before you trust any field, and return 400 if it doesn't match.`,
      }),
    );
  }
  return findings;
}
