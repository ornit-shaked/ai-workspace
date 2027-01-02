---
name: run
description: Use at the start of any piece of work (bug, change, feature, question) to size it and follow the matching track — patch, task, feature or spike — so small work stays cheap and big work gets reviewed.
---

# Run — size the work, follow its track

`L` below = `${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}` (the session-start digest prints the absolute path).

1. **Board first.** `node "$L/scripts/ws.js"` shows in progress, waiting on O, what can start, what is blocked and the inbox, as the default branch has it now (it records PRs and closes merged items first). Inbox drops → skill `triage` first. Never start an item someone else holds.
2. **No request of your own?** `node "$L/scripts/ws.js" take` claims the first item that can start and opens its worktree; go to step 4.
3. **A request:** size it with the rule (`node "$L/scripts/route.js"`; unsure → the smaller track), then `node "$L/scripts/ws.js" start <slug> --track <track> --title "<title>"`. It claims the item and opens `.worktrees/<slug>` from the fresh default branch (or keeps your current branch if your tool gave you one). Work only there.
4. **Follow the track:** `node "$L/scripts/route.js" <track>` prints the steps. Do those steps, nothing more.
5. **Keep the board true:** `ws.js next <slug> "<next step>"` when you stop or finish a step; `ws.js set <slug> --after <other>` or `--waits "<what>"` when blocked; `ws.js wait <slug> "<question>"` when only O can answer. Bugs or ideas outside the item → `ws.js inbox "<text>"`, never fixed here. `ship.js` hands over (default branch merged in, full tests, PR, board); the item is done when O merges.

## Asking instead of stopping
Before asking O anything, ask the advisor that owns it, as a sub-agent with fresh context (Claude/Devin/Cursor: the agent by name; Codex: spawn the custom agent; no sub-agents: answer it yourself in a separate pass using only that advisor's file and sources):
- `architect` — where it belongs, contracts, spec/plan/ADR approval (decisions themselves: skill `adr`)
- `product` — scope, priority, taste, "is this inside the goal"
- `qa` — what to test, is it done
- `reviewer` — finished work, by someone who didn't write it
- `researcher` — one evidence question (spikes)

Log the answer with the work: `decision: <one line> (<advisor>, <source>)` in the commit or spec.

**Only O decides:** what the goal file lists under "Owner decides" (default: money or paid services, anything public, deleting user data, security or privacy of user data, superseding her decisions, changing the goal), merging, and any question no advisor's sources settle. ADRs follow the escalation rule in skill `adr`. Put an owner question on the board with `ws.js wait` and carry on with the parts that don't depend on it. When she answers a standing question, record it once: `ws.js decide "<area> | <decision>"`.

## Cost rules
- Patch: no sub-agents, no documents. Task: no documents. Feature: brief, spec, plan in `.features/<slug>/`.
- Tests only through `node "$L/scripts/test.js" --scope <scope>` at the scope the step names. Never the full suite after each edit.
- Give sub-agents paths, not file contents; take back a few lines, not a transcript.
- Shared files (`work-state.md`, history, decisions, lessons) change only through `ws.js`, never in a branch.
