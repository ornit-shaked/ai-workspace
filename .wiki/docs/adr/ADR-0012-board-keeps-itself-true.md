# 0012 — The board keeps itself true: scripts write what git knows, hooks enforce the routine, one inbox

Date: 2027-01-02 · Status: accepted · Decided-by: O
Context: O only adds tasks; every agent must run the same routine without being told (claim, fresh worktree, default branch in before the PR, board current). Under 4.1, 4 of kiddi-verse's 5 board items were wrong on 2027-01-01 because every board write was voluntary and cloud sessions don't load plugin hooks.
Decision: `ws.js` derives PR, merge and activity from GitHub and git (by branch); adds `after:`, `waits:`, `seen:`, an `[.]` inbox and `take`. `ship.js` merges the default branch in and tests before the PR. `hooks/guard.js` denies default-branch commits and holds a Stop once when the board is behind. A launcher and a `CLAUDE.md` block carry it to hookless sessions.
Options: GitHub Issues/Projects as the board — a second source of truth and an API call per read; live daemon agents per list — more infrastructure before the routine itself is reliable; rules only — what failed in 4.1.
Evidence: kiddi-verse work-state vs PRs #61, #62, #66 (2027-01-01); hooks and cloud-session docs (code.claude.com, 2027-01-01).
Against: hooks are Claude Code only, and cloud sessions that may push only their own branch can't write the board on master. The rules and ship.js still carry the routine there; board writes from such sessions wait for O's permission (open decision).
Revisit if: the guard blocks legitimate work more than it catches drift, or cloud sessions become the main workers.
