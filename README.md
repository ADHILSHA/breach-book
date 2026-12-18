# Breach Book

An open playbook of real, already-fixed data leaks in AI-built apps, each paired with a scanner check that catches the same mistake.

> **Status:** in progress. v1 launches on 12 January 2027 with 25 entries, 7 checks, an `npx` CLI, a GitHub Action and an agent skill. Nothing here is published to npm yet.

## The hard rule

Breach Book is a safety guide, not a target list.

1. **Disclosed and fixed only.** Every entry links a public disclosure and public evidence of the fix.
2. **Describe the mistake, never the attack.** Entries show what was misconfigured and the safe pattern. No exploit steps, proof-of-concept scripts or request sequences.
3. **No live targets.** No URLs, project IDs or endpoints of affected apps. A company is named only when the public disclosure named it.
4. **No leaked material.** No copied records, screenshots of personal data, or keys and tokens, even revoked ones.
5. **Scan only what you own.** The scanner is read-only, masks any secret it finds and never prints row contents.
6. **New leaks go to the owner, not here.** See [SECURITY.md](SECURITY.md).
7. **Takedown on request.** An affected party can ask for their name to be removed, and it is removed.

## The 7 checks

| Check | What it catches |
| --- | --- |
| `supabase-open-table` | Tables readable with the public anon key (row-level security off) |
| `secret-in-bundle` | Service-role or private API keys shipped to the browser |
| `firebase-open-rules` | Firestore or Realtime Database rules open to everyone |
| `public-bucket` | Storage buckets that list or serve private files |
| `unauthed-route` | API routes with no auth check |
| `unsigned-webhook` | Payment webhooks that skip signature checks |
| `open-cors` | CORS that allows any origin with credentials |

## Try it

Breach Book isn't on npm yet, so run it from a clone:

```sh
npm install
npm run build
node dist/cli.js scan path/to/your-app
```

It reads your code and changes nothing. Each finding shows the fix and links the real cases in [`entries/`](entries/). Add `--url https://your-app.example` to also run read-only checks against a deployed app you own, `--json` for machine output, or run `node dist/cli.js checks` to list the checks. Each check has a page in [`docs/checks/`](docs/checks/) on what it reads and what it can't see.

All 25 real cases are listed by check in [`INDEX.md`](INDEX.md).

- **In CI:** the GitHub Action scans each push and shows findings in the Security tab. See [`docs/github-action.md`](docs/github-action.md).
- **In your coding agent:** copy [`skills/breach-book/`](skills/breach-book/) into your agent's skills folder so it can run the scan and explain each fix.

## Contributing

New entries are welcome if they follow the hard rule. Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## Licence

The scanner and all code are [MIT](LICENSE). The playbook entries in `entries/` are [CC BY 4.0](entries/LICENSE).
