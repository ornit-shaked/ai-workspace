# Plan — board autopilot
- [x] 1. board.js: `.` mark, optional track, seen/after/waits/before, inbox/set/drop ops, blocker, slugify (test: board 4.2)
- [x] 2. view.js: groups and lines shared by prime and `ws.js` list; liveness from refs (tests: prime, take)
- [x] 3. ws.js: take, inbox, set, drop, note, migrate; sync by branch (tests: take, migrate, github)
- [x] 4. ship.js: merge base, tests, board next (test: ship)
- [x] 5. hooks/guard.js + hooks.json (test: guard)
- [x] 6. migrate: lc.js launcher + routine block on the default branch (test: routine, migrate)
- [x] 7. Rules, skills run/wrap/ship/triage, tracks.json + flow, README, UPGRADE-4.2, ADR-0012, versions 4.2.0
- [x] 8. ADR-0013: recent, checkpoint (+ SessionEnd/PreCompact), lean prime, notes, CI-first ship, wrap trimmed, history no longer installed; docs/guide.html (tests: checkpoint, guard SessionEnd, prime)
Test scope: full after 3, 5, 7.
