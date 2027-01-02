# Board autopilot and one inbox (lifecycle 4.2)
Problem:   O tracks work in her head, WhatsApp and Duet, and repeats the routine (claim, worktree, pull master before the PR, update the board) in every task; the board drifts (4 of 5 kiddi-verse items wrong, 2027-01-01).
Outcome:   O drops anything in one inbox; any new session sees what's in progress, blocked, waiting and next, takes the next item and runs the routine by itself.
Done when: 1. `ws.js take` claims the first startable item, skips `after`/`waits`, exits 3 with reasons when none (test).
           2. A PR merged from a branch closes its item without a recorded PR number (test via gh stub).
           3. `ship.js` refuses to push until the default branch is merged in and tests pass (test).
           4. guard denies a commit on the default branch and holds a stale Stop once (test).
           5. `ws.js inbox` + skill `triage` + `ws.js migrate` move kiddi-verse's old sections out and its backlog into drops (test on its shape).
           6. /clear leaves the branch pushed and the board note current with no wrap (test: SessionEnd).
Not doing: self-restarting runner (next step), cloud scheduled tasks, cross-repo routing in code, a new learning loop (separate research).
Risk:      hooks, a new command contract, every project's CLAUDE.md.
Open:      where O's single front door lives (decision for O); cloud sessions writing the board on master (decision for O).
