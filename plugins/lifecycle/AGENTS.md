# lifecycle — always-on rules

Loaded at session start (Claude Code: prime hook; Devin: manifest rules; Codex/Cursor: scripts/export.js). Keep ≤20 lines.

## Lifecycle
- Every piece of work: size it and follow its track only — skill `run`. Patch (≤3 files, one area) · Task (≤10 files, no new contract) · Feature (bigger or a risk flag) · Spike (a question). Track steps: `node "${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}/scripts/route.js" <track>`.
- One shared board on the default branch: `node "${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}/scripts/ws.js"`. Claim before you work (`ws.js start <slug>`); never take an item someone holds; never work on the default branch.
- `work-state.md`, history, owner decisions and lessons change only through `ws.js`, never in a branch.
- The project's goal file (printed at session start) says what good means here: follow its priorities, lifetime and constraints, not speed alone.
- Ask an advisor (architect, product, qa, reviewer, researcher) before asking the owner (O). O decides only what the goal file lists under "Owner decides", merging, and what no advisor's sources settle — `ws.js wait <slug> "<question>"`, then carry on with the rest.
- Architectural question: skill `adr` — existing ADRs first; a new one only past its gate, with evidence; agents write and accept ADRs.
- Tests: `node "${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}/scripts/test.js" --scope affected|full` at the scope the step names, never the full suite after each edit.
- Writing or reviewing code: skill `engineering` and its `standard.md`. Finished work: task/feature → independent review (`node "${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}/scripts/review.js"`, exit 3 → `reviewer` agent); patch → read your own diff, plus `review.js --lens design,footprint` when a runner exists. Record SYSTEM lines (`ws.js lesson`). Then skill `ship`. O merges.
- Session end: `ws.js next <slug> "<next step>"` and `ws.js log "<topic> | <outcome>"` (skill `wrap`).
