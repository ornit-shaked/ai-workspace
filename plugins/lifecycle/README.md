# Lifecycle Plugin

Right-sized process for any coding agent: small work stays cheap, big work gets reviewed, agents ask advisor agents instead of you, and every agent sees who works on what.

**Version:** 4.2.0 • **License:** MIT • **Works with:** Claude Code, Devin (plugin), Codex, Cursor (`scripts/export.js`) • Upgrading: [UPGRADE-4.2.md](UPGRADE-4.2.md) · from 3.x: [UPGRADE-4.0.md](UPGRADE-4.0.md)

**How to work with it:** [docs/guide.html](docs/guide.html), a short slide walkthrough (offline). **The tracks:** [docs/flow.html](docs/flow.html), drawn from [tracks.json](tracks.json), the same file the agents follow.

---

## How it works

```
 drop anything ─ ws.js inbox "<text>"   (O or any agent; bugs found mid-task too)
      │
 session start ─ prime: board + the routine (hook; cloud: node .ai-workspace/lc.js prime)
      │
 triage ─ each drop becomes a sized item, a note on one, or lands where it belongs
      │
 take ─ ws.js take claims the first item that can start, in a worktree from the fresh default branch
      │   (or size a new request: skill `run`)
      │
      ├─ Spike    a question      → research (parallel researchers) → decision → new items
      ├─ Patch    ≤3 files        → claim → fix → affected tests → read diff → PR
      ├─ Task     ≤10 files       → claim → build → qa → independent review → full tests → PR
      └─ Feature  bigger / risky  → claim → brief → spec → review → architect approves
                                    → plan → review → architect approves → build → qa → review → PR
      │
 ship.js ─ merges the fresh default branch in, push, PR, waits for GitHub CI; green → the item waits on you
      │
 /clear or exit ─ SessionEnd runs ws.js checkpoint: branch pushed, board note refreshed (no LLM)
      │
 you merge ─ the board marks it done; items waiting on it can start
```

Four ideas carry it:

1. **The size picks the track.** A one-line bug never pays for a spec, sub-agents or a reviewer. Only the chosen track's steps load (`route.js <track>` prints ~10 lines).
2. **Advisors answer before you are asked.** Read-only agents with fresh context answer from the repo's own sources. You get only what they can't settle, or what only you may decide.
3. **One board, on the default branch, that keeps itself true.** Every agent reads and writes the same `work-state.md` on `master`/`main`, so nobody takes work someone else holds. Scripts write what git and GitHub already know (PR opened, merged, last activity); hooks stop work on the default branch and a stale note.
4. **The goal and the ADRs carry the intent.** `.project-brain/goal.md` says what good means here (lifetime, priorities, where it runs, what only you decide); agents optimise for that, not for speed alone. Architectural decisions are agent-owned ADRs, written with evidence and checked by the architect, so the next agent knows why.

## The board (`work-state.md` on the default branch)

```
- [?] **fix-login** (patch) — Login fails on Safari | branch: fix-login | by: claude | since: 2026-12-29 | seen: 2026-12-29T14:02 | pr: #12 | next: O: review and merge PR #12
- [?] **pricing** (feature) — Annual plans | branch: pricing | by: codex | since: 2026-12-28 | next: O: annual discount 15% or 20%?
- [ ] **dark-mode** (task) — Dark theme for settings | after: fix-login
- [ ] **voices** (task) — Hebrew voices | waits: voice credit, resets 2027-01-31
- [.] **drop-2701021135** — the door in C03 peeks through
```
`[.]` inbox drop · `[ ]` ready · `[~]` in progress · `[?]` waiting on you (O) · `[x]` done (moved to Done). Board order is priority. `after:` items that must merge first; `waits:` something outside the repo; `seen:` last board write. An item is free again after `leaseHours` (24) with no board write and no commit on its branch.

`scripts/ws.js` is the only writer. It commits straight onto the default branch with git plumbing (no checkout, no merge) and a compare-and-swap push, retrying on the new tip when another agent wrote first. A branch never edits these files, so PRs never conflict on them. Without a remote it works the same on local branches, since all worktrees share refs.

| Command | Does |
|---|---|
| `ws.js` | the board now: in progress, waiting on O, can start, blocked, inbox (records PRs and closes merged items by branch first) |
| `ws.js inbox "…"` | drop anything in; skill `triage` sizes or routes it |
| `ws.js take [--track t]` | claim the first item that can start (else a silent claim); exit 3 with the reason when none |
| `ws.js start <slug> --track <t> --title "…"` | claim (adds it if new, or sizes a drop); opens `.worktrees/<slug>` from the fresh default branch, or keeps your current branch |
| `ws.js add <slug> --track <t>` · `set <slug> --after a,b --waits "…" --before <slug>` · `drop <slug>` | new item or size a drop · blocked-by, waiting, priority ("" clears) · remove |
| `ws.js next <slug> "…"` · `wait <slug> "…"` · `note <slug> "…"` · `notes <slug>` | where to resume · question for you · add to / print `.project-brain/items/<slug>.md` (your feedback; edit it on the default branch too) |
| `ws.js checkpoint` · `recent [n]` | record the branch's state without an LLM (push, claim, refresh a stale note; SessionEnd runs it) · last merged PRs: what happened lately |
| `ws.js pr`, `release`, `done`, `sync`, `migrate` | record PR · give back · finish · finish what merged · once per project: archive old sections (open lines to the inbox), add the launcher and the routine block |
| `ws.js decide` · `lesson` · `drop-lesson` · `log` | your standing decision · lesson inbox (review SYSTEM lines) · remove a processed lesson · old history file (kept for pre-4.2 projects) |

The same rule covers `decisions.md`, `.project-brain/inbox/lessons.md` and `.project-brain/items/`. There is no session history file any more: merged PRs are the history (`ws.js recent`).

## The routine, enforced

| Step | What makes it happen |
|---|---|
| Start from the board, never from memory | SessionStart prints it (on `/clear` too); cloud sessions and Duet threads run `node .ai-workspace/lc.js prime`, from the block `ws.js migrate` puts in `CLAUDE.md`/`AGENTS.md` |
| Claim, fresh worktree from the default branch | `ws.js take` / `start` |
| Never commit or push on the default branch | `hooks/guard.js` (PreToolUse) denies it |
| Bugs found mid-task go to the inbox, not into this task | rule, and `ws.js inbox` |
| Default branch merged in before the PR; checks on GitHub, not on your machine; board updated | `ship.js` |
| Nothing lost on `/clear`, exit or compact | SessionEnd hook → `ws.js checkpoint`; PreCompact keeps the item and its notes in the summary; `ws.js checkpoint` by hand works the same |
| Board note current when you stop | `hooks/guard.js` (Stop) holds the turn once when a branch has no item, or its commits are newer than its note by `nudgeMinutes` (60) |
| Done when merged | `ws.js sync`, on every `ws.js` / `take` |

The guard hook is Claude Code only; Devin and Codex follow the same routine from the rules.

## Advisors (`agents/`)

| Advisor | Ask it | Approves |
|---|---|---|
| `architect` | where code belongs, contracts, whether it needs an ADR | specs, plans and ADRs written by another agent, unless the owner rule applies |
| `product` | scope, priority, taste, "is this inside the goal" | — |
| `qa` | what to test, is it done (runs the checks) | done / gaps |
| `reviewer` | finished work it didn't write | BROKEN / SYSTEM / OK, via skill `review` |
| `researcher` | one evidence question (spikes) | — |

All read-only except that `qa` and `reviewer` may run read-only commands. Generic sources (goal file, ADRs, `AGENTS.md`/`CLAUDE.md`, rule folders, owner decisions, roadmap, board) plus any project sources you list in `.ai-workspace/lifecycle.json`.

**Only you decide:** what the goal file lists under "Owner decides" (default: money or paid services, anything public, deleting user data, security or privacy of user data, superseding your decisions, changing the goal), merging, and questions no advisor's sources settle. Those go on the board as `[?]` and the agent carries on with the rest.

## Goal and ADRs

| When | What happens |
|---|---|
| New project | The agent drafts `.project-brain/goal.md` with you (purpose, lifetime, runs on, priorities, constraints, done means, owner list), then writes 3-8 founding ADRs from it. |
| Existing project | The agent drafts the goal from the repo (README, vision, AGENTS.md, ADRs) and asks you only what's missing. Existing ADRs bind. |
| An architectural question | Skill `adr`: existing ADRs first → gate (hard to reverse, surprising, real trade-off) → research (≥2 options, evidence, counter-argument, revisit-if) → short ADR → the architect checks it → accepted. |
| It goes to you only when | it contradicts a decision marked `Decided-by: O` (older ADRs count as yours), conflicts with the goal file, is on its owner list, or two options stay tied on the project's priorities after research and the check. Then it waits as `proposed` and work continues around it. |

ADR format (≤15 lines): `record-decision/policies/adr.md`. ADR folder: `docs/adr/`, or `files.adr` in `.ai-workspace/lifecycle.json`.

## Skills

| Skill | Use |
|---|---|
| `run` | size the work, claim it, follow its track, ask advisors |
| `adr` | architectural decisions and founding ADRs: look first, gate, research, write, check |
| `engineering` (+ `standard.md`) | senior-engineer checklist; `standard.md` is the design bar writer and reviewer share |
| `write-feature` · `write-spec` · `write-plan` | the feature track's three documents in `.features/<slug>/` |
| `review` (+ `checklists.md`) | independent review: design, footprint, bugs, security, conformance → BROKEN / SYSTEM / OK |
| `triage` | every inbox drop becomes a sized item, a note on one, or lands where it belongs |
| `ship` | handover: default branch merged in, tests, push, PR, board |
| `prime` · `wrap` | who you are and your next task · branch pushed and the board note exact for the next agent |
| `record-decision` · `plan-product` · `dream` | ADR or rule · roadmap · turn lessons into rule changes as one PR (wrap triggers it) |
| `setup` | creates the project files (runs by itself on hosts with hooks) |

## Scripts (no LLM tokens)

| Script | Does |
|---|---|
| `scripts/ws.js` | the board and shared memory (above) |
| `scripts/route.js [track]` | size rule, or one track as a checklist |
| `scripts/test.js --scope affected\|full` | tests at the step's scope; one line on green, failing lines on red, full log under `.git/lifecycle/test-runs/` |
| `scripts/ship.js [--scope affected] [--wait]` | merge the default branch in, push, open or reuse the PR (`gh`), wait for CI (no CI: tests here), green → item waits on O |
| `hooks/guard.js` | PreToolUse + Stop guard (above) |
| `.ai-workspace/lc.js <ws\|prime\|route\|ship\|test\|review>` | project launcher (`ws.js migrate` adds it): runs the installed plugin, else a cached clone (cloud) |
| `scripts/flow.js` | redraw `docs/flow.html` from `tracks.json` |
| `scripts/review.js [--lens …] [--print]` | the review on another agent CLI (`review.runner`); exit 3 → use the `reviewer` agent |
| `scripts/export.js` | install skills, advisors and rules for Codex / Cursor |

## Install

**Claude Code**
```bash
claude plugin marketplace add https://github.com/ornit-shaked/ai-workspace
claude plugin install lifecycle@ornit-workspace
```
**Devin:** `devin plugins install "https://github.com/ornit-shaked/ai-workspace.git#plugins/lifecycle"` (advisors run in Devin CLI/Desktop; cloud runs the rest).

**Codex / Cursor:** clone this repo once, then
```bash
node plugins/lifecycle/scripts/export.js codex     # ~/.agents/skills, ~/.codex/agents/*.toml, rules in ~/.codex/AGENTS.md
node plugins/lifecycle/scripts/export.js cursor    # ~/.agents/skills, ~/.cursor/agents/*.md, prints rules for User Rules
node plugins/lifecycle/skills/setup/script.js      # in each project, once (no hooks there)
```
Skills, advisors and rules are user-level; setup adds only the project's own memory files (`work-state.md`, `.project-brain/`). `git pull` here updates the scripts; re-run export when skills or advisors change.

## Project settings (optional): `.ai-workspace/lifecycle.json`

```json
{
  "tests": {
    "affected": "flutter test {tests}",
    "full": "bash tool/verify.sh full",
    "map": [["^lib/(.*)\\.dart$", "test/$1_test.dart"]]
  },
  "advisors": {
    "product": { "sources": ["wiki/vision.md", "studio/content/**/owner-notes.md"] },
    "qa": { "sources": [".claude/rules/test-purpose.md"] }
  },
  "files": { "decisions": "docs/owner-decisions.md", "adr": "docs/adr", "goal": "wiki/goal.md" },
  "leaseHours": 24,
  "nudgeMinutes": 60,
  "ship": { "checks": "auto", "waitMinutes": 8 },
  "review": { "runner": "codex exec -" }
}
```
Without `tests`, `test.js` detects npm, Flutter/Dart or pytest. Without `advisors`, advisors use the generic sources. `review.runner`: `"auto"` (default: Codex when installed and this isn't a Codex session; otherwise, or if the runner fails, the `reviewer` agent), `"agent"`, or any command that reads the prompt on stdin (`claude -p`, `codex exec -`).

## What it costs per session

| | Context cost |
|---|---|
| Session start | who you are, your next task, goal path + owner list, the routine: about 2.5 KB (prime is a script: no LLM call) |
| Skill list | one description per skill (~13 lines) |
| Patch | `run` + `engineering` + the patch checklist; no sub-agents |
| Task | + `qa` and `reviewer` sub-agents (fresh contexts, a few lines back) |
| Feature | + three documents, two reviews, two approvals |
