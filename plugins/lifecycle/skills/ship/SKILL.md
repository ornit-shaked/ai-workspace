---
name: ship
description: Use when work on a mission branch is finished and reviewed — commit, push, open the PR and record it on the board.
---

# Ship

1. Commit: conventional message `<type>(<slug>): <what>`; type `fix` for a patch or bug, `feat` for new behaviour, `refactor`/`docs`/`chore` otherwise.
2. Write the PR body to a temp file, in the repo's PR template if it has one, else:
   **Before:** what a user or caller saw. **After:** what they see now. **How:** 2-4 lines. **Checks:** the test.js lines that passed, open items from review, `decision:` lines from advisors.
3. `node "${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}/scripts/ship.js" --slug <slug> --title "<title>" --body-file <file>`
   It refuses the default branch, merges the fresh default branch in (a conflict stops it with the files to resolve), pushes, opens or reuses the PR and waits for GitHub CI (no CI: runs the tests here first). Green → the board item waits on O. Red → it prints the failing checks; fix, commit, ship again. Still running after `ship.waitMinutes` → exit 4; `ship.js --slug <slug> --wait` later. Without GitHub it prints the compare URL.
4. Never merge. O merges; the board marks the item done when the PR merges. Review changes requested → fix, `ws.js next`, ship again.
