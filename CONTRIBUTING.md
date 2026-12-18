# Contributing to Breach Book

Thanks for helping. Breach Book only works if every entry can be trusted and none of them helps anyone attack a real app. So the hard rule below comes before everything else, including star counts and launch dates. An entry that breaks it does not ship.

## The hard rule

1. **Disclosed and fixed only.** An entry needs a public disclosure (a vendor advisory, a CVE, a researcher's write-up or reputable press) and public evidence that it was fixed. If either is missing, the entry waits.
2. **Describe the mistake, never the attack.** Say what was misconfigured and show the safe pattern. No exploit steps, proof-of-concept scripts or request sequences against a real app.
3. **No live targets.** No URLs, project IDs or endpoints of the affected app. Name a company only if the public disclosure named it.
4. **No leaked material.** No copied records, screenshots of personal data, or keys and tokens, even revoked ones.
5. **Scan only what you own.** The scanner is read-only, masks any secret it finds and never prints row contents. Changes to the scanner must keep it that way.
6. **New leaks go to the owner, not the repo.** If you found a leak that is not fixed yet, don't open an issue or a pull request. Report it to the app's owner or vendor. See [SECURITY.md](SECURITY.md).
7. **Takedown on request.** An affected party can ask for their name to be removed, and it is removed.

## Adding an entry

Every new entry must link both:

- **(a) the public disclosure**, and
- **(b) the public fix evidence**: a vendor statement, changelog, patched release, advisory marked fixed, or a researcher's update saying it was fixed.

The maintainer opens both links before merging. A pull request missing either is closed with a pointer to this section.

### Steps

1. Copy `entries/_TEMPLATE.md` to `entries/BB-NNN-short-slug.md`, using the next free number.
2. Fill in the front matter. `check` must be one of the 7 checks listed in the README, and the entry must describe the mistake that check catches.
3. Write the body in about 150 words, under three headings:
   - **What went wrong:** the mistake, in plain words.
   - **How to spot it:** what to look for in your own code or config, which is what the check looks for too.
   - **The fix:** the safe pattern, as a short code snippet that uses placeholders such as `process.env.STRIPE_WEBHOOK_SECRET`, never real values.
4. Run `npm run check:entries`. It checks the front matter and looks for things the hard rule forbids, such as keys, tokens and app hosts. It can't catch everything, so read your entry against the rule yourself too.
5. Run `npm run index`. It adds your entry to `INDEX.md` and updates the counts in the README. `check:entries` fails until you do.
6. Open a pull request and fill in the template.

### Front matter

| Field | What goes in it |
| --- | --- |
| `id` | `BB-` and three digits, matching the file name |
| `title` | The mistake, not the company: "Database tables readable with the public key" |
| `check` | One of the 7 check ids |
| `stack` | A list such as `[supabase, nextjs]` |
| `builder` | The AI app builder, only if the disclosure names it. Leave it out otherwise. |
| `disclosed` | Date of the public disclosure, `YYYY-MM-DD` |
| `fixed` | Date the fix was public, `YYYY-MM-DD` |
| `disclosure` | Link to the public disclosure |
| `fix_evidence` | Link to the public fix evidence |
| `impact` | What was exposed, as the disclosure reports it, without copying any of it |

## Changing the scanner

The scanner is Node and TypeScript. Before you open a pull request, run:

```sh
npm ci
npm run typecheck
npm test
npm run check:entries
```

A new or changed check needs a test against `fixtures/demo-app/`, which has each mistake planted on purpose. Don't fix the demo app; it is meant to be insecure. The scanner must stay read-only: no writes, no requests that change data, no reading row contents, and any secret it reports is masked.

## Licence

By contributing, you agree that code you add is released under the [MIT licence](LICENSE) and entries you add are released under [CC BY 4.0](entries/LICENSE).
