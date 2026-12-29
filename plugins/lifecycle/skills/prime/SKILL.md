---
name: prime
description: Use when the user asks for the session digest or "where are we" — re-prints the board, last session and the always-on rules. Runs by itself at session start on hosts with hooks.
---

# Prime

Run `node "${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}/skills/prime/run.js" --text` and act on it. For the live board (fetches first): `node "${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}/scripts/ws.js"`.

Read full history only when the chosen item needs it (grep, don't load).
