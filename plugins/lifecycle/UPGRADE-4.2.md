# Upgrading to lifecycle 4.2

`claude plugin update lifecycle`, then once per project, from any branch (the session digest reminds you):

```bash
node "$(ls -d ~/.claude/plugins/cache/ornit-workspace/lifecycle/4.2*/ | tail -1)scripts/ws.js" migrate
```
It writes to the default branch in one commit, like every board write: old work-state sections → `.project-brain/archive/work-state-legacy.md`, their open lines → inbox drops, plus `.ai-workspace/lc.js` and a 4-line routine block in `CLAUDE.md` (else `AGENTS.md`), so cloud sessions and Duet threads follow the board too. After that, `node .ai-workspace/lc.js ws` works everywhere. `.project-brain/memory/history.md` is no longer written; keep or delete it.

| 4.1 | 4.2 |
|---|---|
| The board was right only if agents remembered | PR opened/merged and last activity come from git and GitHub; a Stop hook asks for the note once when it's stale |
| Merged work closed only with a recorded PR number | found by branch |
| No blocked-by, no waiting on something outside | `ws.js set <slug> --after a,b` · `--waits "…"`; `ws.js take` skips them |
| Agent picks what's next | `ws.js take`: first item that can start (board order = priority), else a claim silent for 24 h |
| Backlog sections edited by hand | `ws.js inbox "…"`; skill `triage` sizes or routes each drop |
| ship pushed whatever the branch had | ship merges the fresh default branch in and runs the tests first |
| Nothing stopped a commit on master | guard hook denies it |
| `ship.js` ran the full suite on your machine | GitHub CI runs it; ship waits for the verdict (`ship.checks`); affected tests still run locally while building |
| `wrap` wrote history and free-form lessons | merged PRs are the history (`ws.js recent`); lessons only from review findings; `/clear` runs `ws.js checkpoint` |
| Prime printed the goal, the whole board and the last session | who you are, your next task, goal path; the rest behind `ws.js` / `ws.js recent` |
| Feedback lived in the chat and died on `/clear` | `.project-brain/items/<slug>.md`: `ws.js note`/`notes`, or edit it on the default branch |
| `staleDays` | `leaseHours` (old key still read), `nudgeMinutes` |
