---
name: prime
description: Use when the user asks for the session digest or "where are we" — who this session is, its next task and the routine. Runs by itself at session start on hosts with hooks.
---

# Prime

Run `node "${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}/skills/prime/run.js" --text` and act on it. For the live board (fetches first): `node "${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}/scripts/ws.js"`.

What happened lately: `ws.js recent` (merged PRs). O's notes for an item: `ws.js notes <slug>`.
