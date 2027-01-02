---
name: wrap
description: Use at the end of a session, or when the user says wrap — leave the board and history so the next session (any agent) can continue.
---

# Wrap

`L` = `${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}`. All writes go to the default branch through `ws.js`; never edit these files in your branch.

1. **Commit** your branch's work in progress (a WIP commit is fine) so another agent can pick it up.
2. **Board:** `node "$L/scripts/ws.js" next <slug> "<exact next step, blockers>"` (≤25 words); what doesn't fit → `ws.js note <slug> "…"`. Waiting on O → `ws.js wait <slug> "<question>"`. Blocked → `ws.js set <slug> --after <other>` / `--waits "<what>"`. Giving the item up → `ws.js release <slug>`.
3. **History:** `node "$L/scripts/ws.js" log "<slug or topic> | <outcome, ≤12 words>"`. Reverted work → final state only.
4. **Lessons:** every review SYSTEM line not yet recorded (`ws.js lesson "review | <file> | <change>"`). Others only when the user asks, or a future agent on a different task would go wrong without it and it isn't written anywhere: `ws.js lesson "<tag> | <≤15 words>"`.
5. **Learn:** the inbox has 3+ lessons not yet in `inbox/archive/`, or one older than 7 days, and no dream PR is open → skill `dream` on its own branch (patch track), or `ws.js add learn --track patch` if you can't now.
6. Tell the user: done / next / waiting on them — three lines at most.
