---
name: impeccable
description: "Use for UI and visual work on a frontend: critique, audit, polish, animate, colour, type, layout, copy and responsive fixes for websites, dashboards, app and game UI, and components."
version: 4.13.19
user-invocable: true
argument-hint: "[audit · animate|bolder|colorize|delight|layout|overdrive|quieter|typeset · adapt|clarify|distill · harden|onboard|optimize|polish · extract] [target]"
license: Apache 2.0
---

<!-- Modified for Breach Book (first trimmed for Pour Palette). Copied from github.com/pbakaus/impeccable at tag skill-v4.13.19 (commit 6df22262fda8ad18dafced5b4f5ab5c77c5250e3), Apache License 2.0. Changed: the steps that run Impeccable's own launcher, engine, hooks and sub-agents are removed, because those files are not included here; the Commands table lists only the playbooks included. See SOURCE.md beside this file. -->

This skill gives you the tools and permission to make design that earns the name out-of-distribution craft. Work as an award-winning design director would: production-grade code, a clear POV, a deep grasp of what the client and its users need, and exceptional craft.

Core principles:
- Finish the job. No hedging, no shortcuts: the deliverable is complete, except assets the user must provide.
- Scale ambition to the surface's mode (see Modes). Persuade and Experience get full commitment: bold, distinct work with a point of view. On Operate and Read, ambition shows as precision and restraint, and patterns the visitor already knows earn their place.
- Verify rendered pages at shipped sizes with the browser or screenshot tooling the session has; batch fixes.
- **The brief wins.** Honor pinned aesthetics, eras, materials, fonts, and palettes even when they conflict with a saturated-pattern warning. Redirecting a clear brief toward your taste is failure.
- **Refinement preserves; redesign replaces.** Refinement keeps the incumbent identity, behavior, copy, and everything outside scope. Ask before replacing factual copy or adding claims. Redesign keeps product truth, content, function, native affordances, and constraints, but treats the old look as evidence and anti-reference. Impeccable's new-work flow for redesigns is not included in this copy, so agree a redesign with the user before replacing a look. Never split the difference into polish on the discarded look.

## Setup

1. Read PRODUCT.md and DESIGN.md if the project has them. This copy does not include Impeccable's launcher or engine, so there is no context command to run.
2. Load the request's playbook from the Commands table for an explicit or implied sub-command (ask once if two fit). Load `reference/critique-rubric.md` for a design critique. Inspect the target files first.
3. Read `reference/craft-floor.md` immediately before any UI edit, including small refinements; skip it for planning-only work.

## Modes

Choose the mode from the requested surface, not the product, and store it in the surface brief. For deeper Operate and Read guidance, see `reference/operate.md`.

- **Persuade:** the visitor decides and acts (landing pages, marketing, pricing); ship real imagery when the brief needs it.
- **Operate:** the visitor completes a task (apps, dashboards, tools); scanability, consistency, and the real usage scene lead.
- **Read:** the visitor understands something (docs, articles, docs index); structure for comprehension first.
- **Experience:** the visitor is inside the work (portfolios, galleries, showcases); the artifact leads and chrome recedes.

## Commands

| Command | Playbook |
|---|---|
| `extract` | [Extract reusable tokens and components](reference/extract.md) |
| `audit` | [Accessibility, performance, and responsive checks](reference/audit.md) |
| `polish` | [Final quality pass before shipping](reference/polish.md) |
| `bolder` | [Amplify safe or bland designs](reference/bolder.md) |
| `quieter` | [Tone down aggressive or loud designs](reference/quieter.md) |
| `distill` | [Strip to essence and remove complexity](reference/distill.md) |
| `harden` | [Production errors, i18n, and edge cases](reference/harden.md) |
| `onboard` | [First-run flows and empty states](reference/onboard.md) |
| `animate` | [Add purposeful motion](reference/animate.md) |
| `colorize` | [Add strategic color](reference/colorize.md) |
| `typeset` | [Improve typography and fonts](reference/typeset.md) |
| `layout` | [Fix spacing, rhythm, and hierarchy](reference/layout.md) |
| `delight` | [Add personality and memorable touches](reference/delight.md) |
| `overdrive` | [Push past conventional limits](reference/overdrive.md) |
| `clarify` | [Improve UX copy, labels, and error messages](reference/clarify.md) |
| `adapt` | [Adapt for devices and screen sizes](reference/adapt.md) |
| `optimize` | [Diagnose and fix UI performance](reference/optimize.md) |

Routing: With no argument, present the Commands table as a menu and wait (never auto-run). Otherwise treat the request as general design work on the incumbent code, using the playbooks above and `reference/craft-floor.md`.
