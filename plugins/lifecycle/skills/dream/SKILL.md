---
name: dream
description: Use when O asks, or the lessons inbox has review SYSTEM lines — turn them into rule, skill, runbook or ADR changes as one PR, so the next agent doesn't repeat the mistake. Agent-run; the owner reviews the PR.
---

# Dream — turn lessons into better agents

`L` = `${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}`. Claim it like any patch (skill `run`); first do Finish step 3 for earlier runs. Read the inbox as the default branch has it: `git show <remote>/<base>:.project-brain/inbox/lessons.md` (or `files.lessons`). Never edit it in the branch.

## Route each lesson (decide yourself; the PR is the approval)
| Lesson | Goes to |
|---|---|
| True for any project using the plugin (a skill, agent, track or the standard is wrong) | a board item in the plugin's repo (ai-workspace): `plugin-feedback:<plugin> | <change>` in the PR body |
| How agents must work in this repo or one folder | `AGENTS.md` at the root or that folder |
| An architectural decision | skill `adr` (gate first) |
| A recurring procedure | `.project-brain/runbooks/<slug>.md` (When / Steps / Notes) |
| A preference or correction of the owner's | `.project-brain/memory/instructions.md` |
| Future work | `ws.js add <slug> --track <t> --title "…"` |
| Session-only, or already covered | drop it |

## Guards against bloat
- Replace, tighten or delete an existing line before adding one. Search every destination first.
- A new line needs the same lesson twice (inbox plus `inbox/archive/`), or one review SYSTEM line from a Design finding.
- Stay inside budgets: always-on `AGENTS.md` ≤20 lines; an agent ≤25; over budget → merge or cut first.
- Agent files carry the rule only. Why it exists goes in the PR body (lesson → change).
- A lesson that repeats after its rule landed means the rule is wrong: rewrite or remove it.

## Finish
1. One commit per destination file, one PR through skill `ship`; the body lists each lesson → change, and dropped ones with a reason.
2. Archive: append a table to `inbox/archive/YYYY-MM-DD.md` in the branch: the exact inbox line (step 3 matches it) · destination · result.
3. Never drop a line this run archived: the PR may be closed. At the start of each run, `node "$L/scripts/ws.js" drop-lesson "<exact line>"` every inbox line already in `inbox/archive/` on the default branch (its PR merged).
