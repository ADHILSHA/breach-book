---
name: breach-book
description: Check an app you are building for the mistakes behind real, already-fixed data leaks (Supabase tables without row-level security, secret keys in the browser bundle, open Firebase rules, public storage buckets, API routes with no auth check, unsigned payment webhooks, CORS open to any origin with credentials). Use before shipping, after adding a table, route, webhook, bucket or environment variable, or when the user asks whether their app is safe to launch.
---

# Breach Book

Breach Book is a read-only scanner paired with a playbook of real leaks that were publicly disclosed and fixed. Each finding names the mistake, the fix and the real cases it comes from.

## Ground rules

- Scan only code and apps the user owns. If you are not sure the project or a deployed app is theirs, ask.
- The repo scan only reads files. Run it freely inside the user's project.
- `--url` sends read-only requests to a live app. Run it only after the user confirms, in their own words, that they own that app. Never pass `--yes` on their behalf without that.
- Never print, copy or move a secret value you come across. The scanner masks them; keep it that way in what you write.
- Rotating a leaked key is the user's job in their provider's dashboard. Tell them which key and why; don't try to do it.
- Use the playbook to explain the mistake, never to probe someone else's app.

## Run it

From the project root:

```sh
npx breach-book scan --json
```

Until the package is on npm, run it from a clone of the repository with `node dist/cli.js scan <path> --json` after `npm install && npm run build`.

Useful options: `--only <check,...>` to run some checks, `--fail-on medium` to treat medium findings as failures, `--sarif <file>` for SARIF. Exit code 1 means findings at the fail level, 2 a usage error.

## Read the result

Each finding in the JSON has `check`, `severity`, `location`, `line`, `message`, `fix`, `entries` (real cases, with links) and `more` (the check's page). Fix high findings first.

## Fix it

Follow the `fix` text and the check's page. Typical fixes:

- `supabase-open-table`: add a migration that runs `enable row level security` and an owner-scoped policy. For a `security definer` function, check `auth.uid()` inside it or revoke `execute` from `anon` and `public`.
- `secret-in-bundle`: drop the public prefix (`NEXT_PUBLIC_`, `VITE_` and similar), read the value only in server code, and tell the user to rotate the key.
- `firebase-open-rules`: replace open or `request.auth != null` rules with rules that compare `request.auth.uid` with the document's owner.
- `public-bucket`: make the bucket private and serve files through short-lived signed URLs.
- `unauthed-route`: check the session at the top of the handler and scope the query to that user.
- `unsigned-webhook`: verify the provider's signature on the raw body before acting on the event.
- `open-cors`: list the trusted origins instead of echoing the request's origin when credentials are allowed.

Run the scan again after each fix and tell the user what changed and what is left. A clean scan covers these 7 mistakes only; say so rather than calling the app secure.
