# Upgrading to lifecycle 4.0

`claude plugin update lifecycle` (or reinstall on Devin). Setup adds `.project-brain/goal.md` (empty template) and `.project-brain/memory/decisions.md` on the next session and replaces an unedited 3.x `.features/AGENTS.md`. Nothing else in your project moves. The first agent that needs a trade-off drafts the goal from your repo and asks you only what's missing.

## What changed

| 3.x | 4.0 |
|---|---|
| Same flow for every change | Size picks a track: patch, task, feature, spike (skill `run`) |
| Gates flipped by you in `work-state.md` | `architect` advisor approves specs and plans; you decide only the goal file's "Owner decides" list |
| ADRs written when someone remembers | Agent-owned ADRs (skill `adr`): look first, gate, evidence, architect check; to you only by its escalation rule. Existing ADRs without `Decided-by` count as yours |
| No written goal | `.project-brain/goal.md`: purpose, lifetime, priorities, constraints, owner list — printed every session |
| Each branch edits its own `work-state.md` | One board on the default branch, written only by `scripts/ws.js` |
| Features table with gate columns | Board lines `- [~] **slug** (track) — title \| branch … \| next …` |
| `commit-push-pr`, `archive-feature` | `ship` (`scripts/ship.js`); done when the PR merges (`ws.js sync`) |
| Requires `superpowers` | No dependency: `write-plan`, `engineering`, `review` cover it |
| Agents `write-feature`, `write-spec`, `documenter` | Advisors `architect`, `product`, `qa`, `reviewer`, `researcher` |
| Review files with tiers and verdict words | `review`: BROKEN / OK answer |
| Claude Code and Devin | + Codex and Cursor via `scripts/export.js` |

## Your existing work-state.md

- Old fences stay. prime lists the old Features table rows that aren't done as "Older features table".
- The board section is added on the first `ws.js` write. Put an old feature on the board when someone picks it up: `ws.js start <id> --track feature --title "<title>"`.
- Stop editing `work-state.md` in branches. In a branch that is already open, drop its edits to it before the PR merges: `git checkout origin/master -- work-state.md` (main for `main`), then commit.
- Old `lifecycle:prs`, `lifecycle:ready`, `lifecycle:backlog` and `brain:freeform` fences are no longer read or written. They can stay; nothing needs deleting.

## If you had copied advisors into a project

Projects that keep their own `.agents/advisors/` (or `.claude/agents/`) with the same names override nothing in the plugin; the plugin's agents are namespaced (`lifecycle:architect`). Keep project-specific knowledge as sources in `.ai-workspace/lifecycle.json` and delete the copies, or keep the copies and ignore the plugin's.
