---
id: BB-010
title: Sign-up endpoints trusted a public app id instead of checking who was calling
check: unauthed-route
stack: [base44]
builder: base44
disclosed: 2025-07-29
fixed: 2025-07-10
disclosure: https://wiz.io/blog/critical-vulnerability-base44
fix_evidence: https://www.securityweek.com/flaw-in-vibe-coding-platform-base44-exposed-private-enterprise-applications/
impact: Private apps built on the platform, including company internal tools, could be joined by people who were never invited; Wix found no sign of misuse
---
## What went wrong

A vibe-coding platform let builders make private apps limited to invited users. Two of its API routes for registering and verifying accounts did not require any sign-in, and the only thing they asked for was the app's id. That id is visible in the app's own address and code, so it was never a secret. Treating it as proof of access meant private apps were open to anyone. The platform fixed it within a day of the report.

## How to spot it

Look at each API route that creates accounts, grants access or returns private data. If the only check is an id or slug that appears in URLs or client code, the route has no real access control. Breach Book's route check reports routes that touch privileged data with no sign of an auth check.

## The fix

Check the session on the server before the route does anything, and check that this user is allowed into this app.

```ts
const user = await getSessionUser(request);
if (!user || !(await isInvited(user.id, appId))) {
  return new Response("Forbidden", { status: 403 });
}
```
