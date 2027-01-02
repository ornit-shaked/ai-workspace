# lifecycle — always-on rules

Loaded at session start (Claude Code: prime hook; Devin: manifest rules; Codex/Cursor: scripts/export.js). Keep ≤20 lines.

## The routine (every task, whoever asks and however briefly)
- `ws.js` = `node "${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}/scripts/ws.js"`; `scripts/…` below sit beside it.
- A request is a board item. Inbox drops come first: skill `triage`. Then continue your item, or `ws.js take` (claims the first item that can start and opens its worktree from the fresh default branch). A new request: size it (skill `run`), `ws.js start <slug> --track <t> --title "<t>"`.
- Never work or commit on the default branch; only in the item's worktree or branch. Never take an item someone holds.
- Follow the track only: `scripts/route.js <track>`. Tests through `scripts/test.js --scope affected|full` at the scope a step names.
- Found an unrelated bug or idea: `ws.js inbox "<text>"` and carry on; never fix it in this task.
- Blocked by other work: `ws.js set <slug> --after <other>`; by something outside: `--waits "<what, until when>"`; only O can answer: `ws.js wait <slug> "<question>"`. Then carry on with the rest.
- Handover: the track's review (skill `review`, `engineering/standard.md`), then `scripts/ship.js` (merges the default branch in, push, PR, waits for GitHub CI; tests run here only without CI). Never merge; O merges and the board closes the item.
- O's notes for your item: `ws.js notes <slug>`; read them at start and after a compact. Stopping: skill `wrap` (`ws.js checkpoint`, then `ws.js next <slug> "<exact next step>"`). What happened lately: `ws.js recent`.
- `work-state.md`, decisions, lessons and item notes change only through `ws.js` (O may edit notes directly), never in a branch.
- The goal file (printed at start) says what good means here. Ask an advisor before O; O decides only its "Owner decides" list, merging, and what no advisor settles. Architectural question: skill `adr`.
