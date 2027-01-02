---
name: wrap
description: Use when stopping work on an item, or when the user says wrap — leave the branch pushed and the board note exact, so the next session (any agent) continues from there. /clear and session end do the mechanical part by themselves.
---

# Wrap

`L` = `${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}`. Board writes go to the default branch through `ws.js`, never in your branch.

1. **Commit** work in progress (a WIP commit is fine), then `node "$L/scripts/ws.js" checkpoint`: pushes the branch so another agent can continue it, and claims it if it isn't on the board.
2. **Note:** `ws.js next <slug> "<exact next step, blockers>"` (≤25 words); what doesn't fit, and anything O said in this session that the next agent needs → `ws.js note <slug> "…"`. Waiting on O → `ws.js wait <slug> "<question>"`. Blocked → `ws.js set <slug> --after <other>` / `--waits "<what>"`. Giving it up → `ws.js release <slug>`.
3. Tell the user: done / next / waiting on them — three lines at most.

No history line: merged PRs are the history (`ws.js recent`). No lessons here: review findings record their SYSTEM lines when they happen.
