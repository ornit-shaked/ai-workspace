# lifecycle — always-on rules

Loaded at session start (Claude Code: prime hook; Devin: manifest rules; Codex/Cursor: scripts/export.js). Keep ≤20 lines.

## Lifecycle
- Every piece of work: size it and follow its track only — skill `run`. Patch (≤3 files, one area) · Task (≤10 files, no new contract) · Feature (bigger or a risk flag) · Spike (a question). Track steps: `node "${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}/scripts/route.js" <track>`.
- One shared board on the default branch: `node "${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}/scripts/ws.js"`. Claim before you work (`ws.js start <slug>`); never take an item someone holds; never work on the default branch.
- `work-state.md`, history, owner decisions and lessons change only through `ws.js`, never in a branch.
- Ask an advisor (architect, product, qa, reviewer, researcher) before asking the owner (O). O decides only: a public contract she didn't ask for, an ADR, a new dependency or paid service, money, anything public, deleting user data, merging, and what no advisor's sources settle — `ws.js wait <slug> "<question>"`, then carry on with the rest.
- Tests: `node "${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}/scripts/test.js" --scope affected|full` at the scope the step names, never the full suite after each edit.
- Writing or reviewing code: skill `engineering`. Finished work: task/feature → an independent `reviewer`; patch → read your own diff. Then skill `ship`. O merges.
- Session end: `ws.js next <slug> "<next step>"` and `ws.js log "<topic> | <outcome>"` (skill `wrap`).
