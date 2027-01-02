# Spec — board autopilot (lifecycle 4.2)

## Board line
`- [<mark>] **<slug>**[ (<track>)] — <title>[ | branch | by | since | seen | after | waits | next | pr | done]`
- Marks: `.` inbox drop (no track) · ` ` ready · `~` in progress · `?` waiting on O · `x` done.
- `after: a,b` blocks until each slug is done or gone. `waits: <text>` blocks until cleared. Order in the fence = priority.
- `seen: YYYY-MM-DDTHH:MM` (UTC) on start and on next/wait/pr/set of a held item. Activity = max(seen|since, branch tip commit). No activity for `leaseHours` → "silent, free to take".

## Commands (ws.js; all writes through updateShared on the default branch)
- `inbox "<text>"` → `[.]`; slug from the first 5 Latin words, else `drop-<yymmddhhmm>`; unique.
- `add <slug> --track` on a drop sizes it. `set` after/waits/before/title/track, "" clears. `drop` removes (refuses a held item).
- `note <slug> "<text>"` → `.project-brain/items/<slug>.md`, newest first.
- `take [--track]`: sync, first startable, else the oldest silent claim (takeover keeps its branch); none → exit 3 + blockers.
- `sync`: per item with a branch, GitHub's newest PR for that head: record `pr:`, done when merged; recorded PR without gh → git ancestry (as 4.1).
- `migrate`: keep title, Board, Done; rest appended to `files.archive`; `lifecycle:backlog` checkbox lines → drops. Idempotent.

## Enforcement
- `ship.js`: refuse default branch / uncommitted; fetch; merge the default branch in (conflict → abort, list files, exit 1); `test.js --scope <full|affected>` (red → exit 1); push; PR; `ws.js pr` + `wait "review and merge PR …"` (an open PR is never a silent claim).
- `hooks/guard.js` (Claude Code, local refs only, silent without a board fence or for workers): PreToolUse Bash denies `git commit` on the default branch and pushes to it; Stop (skipped when `stop_hook_active`) blocks for tracked edits on the default branch, a branch with commits and no item, or tip − seen > `nudgeMinutes`.
- Hookless sessions: setup installs `.ai-workspace/lc.js` (plugin cache, marketplace clone, else `~/.cache/ai-workspace` refreshed daily) and a fenced routine block in CLAUDE.md, else AGENTS.md, else a new CLAUDE.md.

## Trade-offs
- Merge, not rebase, in ship: pushed branches are shared; rebase would need a force push.
- Stop nudge threshold instead of every commit: each `next` is a push to master.
- Unknown `after:` slugs don't block: a typo must not freeze an item forever; `ws.js` shows the field.
- Devin hooks unchanged: its Stop input is unverified; a guard without `stop_hook_active` could loop.
