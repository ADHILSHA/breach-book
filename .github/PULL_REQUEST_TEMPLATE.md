## What this changes

<!-- One or two sentences. -->

## For a new or changed entry

Both links are required. A pull request missing either is closed with a pointer to CONTRIBUTING.md.

- Public disclosure:
- Public fix evidence:

- [ ] The leak was publicly disclosed **and** publicly fixed.
- [ ] The entry describes the mistake and the safe pattern, with no exploit steps, proof-of-concept code or request sequences.
- [ ] No URLs, project IDs or endpoints of the affected app.
- [ ] No copied records, personal data, keys or tokens, even revoked ones.
- [ ] A company is named only because the public disclosure named it.
- [ ] `npm run check:entries` passes.

## For a scanner change

- [ ] The scanner stays read-only and masks any secret it reports.
- [ ] Tests cover the change against `fixtures/demo-app/`.
- [ ] `npm run typecheck` and `npm test` pass.
