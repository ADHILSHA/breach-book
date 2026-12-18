# unauthed-route

**Severity:** medium

A server route that queries with a privileged client (the Supabase service-role client, Prisma, a database pool, Firebase Admin) skips the database's own rules. If it also never checks who is calling, anyone who finds the URL gets the answer.

## What the repo scan reads

Next.js route handlers (`app/**/route.ts`) and API routes (`pages/api/**`) that use a privileged client and have no sign of an auth check: `auth.getUser()`, `getServerSession()`, `auth()`, `currentUser()`, `verifyIdToken()`, `jwt.verify()`, an `Authorization` header check and similar. Routes covered by a `middleware.ts` that checks auth are left alone, and webhook routes are left to `unsigned-webhook`.

## What it can't see

Auth checks hidden in a helper with an unusual name, and Express or other servers' routes. It is a medium finding because some routes are public on purpose. There is no URL mode for this check, because calling your routes would mean reading their data.

## The fix

Check the signed-in user first and return 401 when there is none, then scope every query to that user.

Next.js on authentication: https://nextjs.org/docs/app/guides/authentication
