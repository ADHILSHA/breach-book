# Where this skill comes from

This folder holds a trimmed copy of **Impeccable**, Paul Bakaus's open-source design skill for coding agents.

- **Source:** https://github.com/pbakaus/impeccable (owner `pbakaus`; `package.json` and `.claude-plugin/plugin.json` there name Paul Bakaus as author)
- **Pinned to:** tag `skill-v4.13.19`, commit `6df22262fda8ad18dafced5b4f5ab5c77c5250e3` (16 Dec 2026), copied from that repo's `.claude/skills/impeccable/`
- **Licence:** Apache License 2.0. The full text is in `LICENSE` and the upstream notices are in `NOTICE.md`, both copied unchanged.
- **Added to Breach Book:** 17 Dec 2026 (same trimmed copy as Pour Palette)

## What is included

Design guidance only, as Markdown:

- `SKILL.md` (modified, see below)
- `reference/`: adapt, animate, audit, bolder, clarify, colorize, craft-floor, critique-rubric, delight, distill, extract, harden, layout, onboard, operate, optimize, overdrive, polish, quieter, typeset

## What is left out, and why

These parts of the upstream skill run code, call the network, or drive other agents, so they are not copied:

- `scripts/` (the `impeccable` launcher downloads a platform binary from GitHub releases and runs it; the live-browser JavaScript, screenshot library and font index go with it)
- The Claude Code hooks in upstream `.claude/settings.json`, which run that launcher after every edit and at the end of each turn
- The sub-agents in upstream `.claude/agents/` and their fallbacks in `reference/degraded/`
- Playbooks built around the engine: new-work, new-work-world, new-work-comp, visualize, shape, craft, init, document, critique, routing, mode-operate, mode-read, mode-persuade, live, live-setup, generate, component-review, region-map, hooks, doctor
- Native iOS and Android playbooks (ios, android, adapt.native, audit.native), which do not apply to this web and command-line project

## What was changed

Each changed file starts with an HTML comment that says so. In short: `SKILL.md`'s setup, routing and Commands table no longer call the launcher and list only the playbooks included, and ten reference files (adapt, animate, audit, bolder, colorize, craft-floor, critique-rubric, layout, polish, typeset) lose the lines that ran Impeccable commands or pointed at files that are not here. The other ten reference files are byte-for-byte copies.

## Keeping it out of the package

Nothing here is imported by the scanner, and the npm package lists only its own build output, so this folder is never published to npm.

## Updating

Pick a newer `skill-v*` tag on the upstream repo, read the changed files, repeat the same trimming, and update the tag and commit above.
