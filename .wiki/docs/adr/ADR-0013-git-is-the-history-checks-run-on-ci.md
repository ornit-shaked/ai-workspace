# 0013 — Git and GitHub are the history; sessions record state by script; checks run on CI

Date: 2027-01-02 · Status: accepted · Decided-by: O
Context: O clears sessions often. `wrap` was the only writer, so `/clear` left nothing; the history file repeated what merged PRs already say and cost an LLM write and a read each session; wrap also saved low-value lessons; local test runs cost her machine time. Goal priority: token cost, no manual steps.
Decision: no session history file — `ws.js recent` reads merged PRs (git log without GitHub). `ws.js checkpoint` (SessionEnd hook, wrap, or by hand) pushes the branch and refreshes a stale board note with no LLM. Prime prints only who the session is, its next task, the goal path and the routine. Per-item notes files hold O's feedback across clears. With GitHub CI, `ship.js` pushes and waits for CI instead of testing locally.
Script-only writers (hooks, checkpoint) never create items or change an item's mark or owner; they push and refresh `next` on active items only.
Options: wrap `/clear` in a custom command — hooks already fire on clear; keep history and summarise it — duplicates PR text; poll CI inside the LLM — costs tokens while waiting.
Evidence: SessionEnd matchers include `clear` (code.claude.com/docs/en/hooks, 2027-01-02); kiddi-verse history vs PR titles (2027-01-01).
Against: hooks may not fire in every client; checkpoint and state derived from git and PRs work without them, and `ws.js checkpoint` is the manual equivalent.
Revisit if: CI waits block agents for long, or merged PRs miss context that history carried.
