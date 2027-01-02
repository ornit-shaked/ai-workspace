# Upgrading to lifecycle 4.2

`claude plugin update lifecycle`, then once per project, from any branch (the session digest reminds you):

```bash
node "$(ls -d ~/.claude/plugins/cache/ornit-workspace/lifecycle/4.2*/ | tail -1)scripts/ws.js" migrate
```
It writes to the default branch in one commit, like every board write: old work-state sections → `.project-brain/archive/work-state-legacy.md`, their open lines → inbox drops, plus `.ai-workspace/lc.js` and a 4-line routine block in `CLAUDE.md` (else `AGENTS.md`), so cloud sessions and Duet threads follow the board too. After that, `node .ai-workspace/lc.js ws` works everywhere.

| 4.1 | 4.2 |
|---|---|
| The board was right only if agents remembered | PR opened/merged and last activity come from git and GitHub; a Stop hook asks for the note once when it's stale |
| Merged work closed only with a recorded PR number | found by branch |
| No blocked-by, no waiting on something outside | `ws.js set <slug> --after a,b` · `--waits "…"`; `ws.js take` skips them |
| Agent picks what's next | `ws.js take`: first item that can start (board order = priority), else a claim silent for 24 h |
| Backlog sections edited by hand | `ws.js inbox "…"`; skill `triage` sizes or routes each drop |
| ship pushed whatever the branch had | ship merges the fresh default branch in and runs the tests first |
| Nothing stopped a commit on master | guard hook denies it |
| `staleDays` | `leaseHours` (old key still read), `nudgeMinutes` |
