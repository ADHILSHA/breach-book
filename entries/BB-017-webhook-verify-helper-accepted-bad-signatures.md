---
id: BB-017
title: An auth provider's webhook verify helper accepted events with the wrong signature
check: unsigned-webhook
stack: [clerk, nextjs, express]
disclosed: 2025-07-09
fixed: 2025-07-03
disclosure: https://osv.dev/vulnerability/GHSA-9mp4-77wg-rwx9
fix_evidence: https://clerk.com/changelog/2025-07-09-cve-2025-53548
impact: Apps that relied on the helper could accept user and session events that the provider never sent (CVE-2025-53548, fixed in @clerk/backend 2.4.0)
---
## What went wrong

An authentication provider shipped a `verifyWebhook()` helper so apps would not have to check signatures by hand. In a range of releases the helper did not compare the request's signatures against one computed from the received event, so some improperly signed events passed. Apps that synced users, roles or billing from those events could act on data that did not come from the provider. The SDK fixed the comparison in `@clerk/backend` 2.4.0 and matching framework releases.

## How to spot it

List your webhook handlers and the packages that verify them, then check those packages against their security advisories and your lockfile. A verify call is only as good as the version behind it. Breach Book's webhook check confirms a verify call exists, not that the library is current.

## The fix

Upgrade, keep the verify call first in the handler, and reject anything that fails.

```ts
try {
  const evt = await verifyWebhook(req);
} catch {
  return new Response("Invalid signature", { status: 400 });
}
```
