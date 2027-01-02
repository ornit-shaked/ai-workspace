# Spec — board autopilot (lifecycle 4.2)

## Board line
`- [<mark>] **<slug>**[ (<track>)] — <title>[ | branch | by | since | seen | after | waits | next | pr | done]`
- Marks: `.` inbox drop (no track) · ` ` ready · `~` in progress · `?` waiting on O · `x` done.
- `after: a,b` blocks until each slug is done or gone. `waits: <text>` blocks until cleared. Order in the fence = priority.
- `seen:`/`since: YYYY-MM-DDTHH:MMZ` (UTC; older `since:` dates read as UTC midnight) on start and on next/wait/pr/set of a held item. Activity = max(seen|since, branch tip commit). No activity for `leaseHours` → "silent, free to take".

## Commands (ws.js; all writes through updateShared on the default branch)
- `inbox "<text>"` → `[.]`; slug from the first 5 Latin words, else `drop-<yymmddhhmm>`; unique.
- `add <slug> --track` on a drop sizes it. `set` after/waits/before/title/track, "" clears. `drop` removes (refuses a held item).
- `note <slug> "<text>"` → `.project-brain/items/<slug>.md`, newest first.
- `take [--track]`: sync, first startable, else the oldest silent claim after fetching its branch (takeover keeps the branch and fails if the claim moved since); none → exit 3 + blockers.
- `sync`: per item with a branch, GitHub's newest PR for that head, if created after the claim or already recorded: record `pr:`, done when merged; recorded PR without gh → git ancestry (as 4.1).
- `migrate` (idempotent, one commit): keep title, Board, Done; rest appended to `files.archive`; open lines (unchecked boxes in other fences, Ready lines, unfinished Features rows) → drops; `.ai-workspace/lc.js` and the routine block in CLAUDE.md/AGENTS.md on the default branch.

## Session state without an LLM (ADR-0013)
- No history file: `ws.js recent [n]` = last merged PRs (GitHub), else first-parent log of the default branch.
- `ws.js checkpoint`: on a work branch with commits, push them. Only for an active (`~`) item: when commits are newer than the note, `next` = `resume from "<last commit>" … [auto]` (plus uncommitted files and the host name). Waiting, released, done or unclaimed → pushed, board untouched (the Stop guard flags an unclaimed branch). SessionEnd starts it detached (windowsHide); wrap runs it; a human can.
- Prime: silent outside lifecycle projects; who (agent, `LIFECYCLE_ROLE`), board counts, my item and its notes command, else inbox and the next startable item; goal path + owner list; the routine.
- Notes: `.project-brain/items/<slug>.md` on the default branch; `ws.js note/notes`; O may edit it directly; `start`/`take` print it; PreCompact keeps item and notes command in the summary.
- ship checks: `ship.checks` auto → `ci` with `.github/workflows` and a GitHub remote, else `local`. ci: push, PR, poll the repo's Actions runs for the pushed SHA every 15 s (Atomics.wait) up to `waitMinutes`: green → `wait` for O; red → `next "CI red …"`, exit 1; none after 3 min → local tests; timeout → exit 4. `--wait` polls the PR's head SHA (not a local unpushed commit). Other apps' checks are ignored.

## Enforcement
- `ship.js`: refuse default branch / uncommitted; fetch; merge the default branch in (conflict → abort, list files, exit 1); `test.js --scope <full|affected>` (red → exit 1); push; PR; `ws.js pr` + `wait "review and merge PR …"` (an open PR is never a silent claim).
- `hooks/guard.js` (Claude Code, local refs only, silent without a board fence or for workers): PreToolUse Bash denies `git commit` on the default branch and pushes to it; Stop (skipped when `stop_hook_active`) blocks for tracked edits on the default branch, a branch with commits and no item, or tip − seen > `nudgeMinutes`.
- Hookless sessions: `migrate` lands `.ai-workspace/lc.js` (plugin cache, marketplace clone, else `~/.cache/ai-workspace` refreshed daily) and a fenced routine block in CLAUDE.md, else AGENTS.md, else a new CLAUDE.md, on the default branch (setup never dirties a checkout). Prime says when a project isn't migrated.

- Plugins never write tracked files in a checkout: shared files go through updateShared; install bookkeeping under `.ai-workspace/plugins/` is exempt from the guard.

## Trade-offs
- PreToolUse parsing over a git `pre-commit` hook: no install step per clone and it covers pushes; Codex/Cursor sessions rely on the rules and `ship.js`. Revisit if drift shows up there.
- Merge, not rebase, in ship: pushed branches are shared; rebase would need a force push.
- Stop nudge threshold instead of every commit: each `next` is a push to master.
- `set --after` refuses a slug that is neither on the board nor done; a dropped one later stops blocking.
- Devin hooks unchanged: its Stop input is unverified; a guard without `stop_hook_active` could loop.
