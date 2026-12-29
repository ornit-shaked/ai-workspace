# Goal — ai-workspace

Why this exists and what "good" means here, which agents can't read from the code. Printed at every session start. One line per field.

Purpose:      O's plugins that let any coding agent run her projects without babysitting: lifecycle (tracks, advisors, shared board, goal, ADRs, memory) and flutter (Flutter/Flame/Rive setup and rules). Used daily in kiddi-verse.
Success:      agents run a project end to end with few questions to O; nothing copied or re-explained per project.
Lifetime:     product maintained for years, used across all of O's projects.
Runs on:      Claude Code and Devin (plugins; Devin Cloud needs manual setup), Codex and Cursor (export); O works on Windows (autocrlf), also macOS and Linux; Node >=16, no install step.
Priorities:   portability across agents, token cost (usage dashboards flagged long subagent-heavy sessions), correctness, simplicity, then features.
Constraints:  no runtime dependencies; scripts for mechanical steps; minimal agent-facing markdown; no plugin files copied into projects; reuse maintained upstream (flutter/agent-plugins, dart-lang/skills); fast, fail-silent session hooks; CRLF-safe edits.
Not doing:    lock-in to one agent tool; per-project forks of plugin skills.
Done means:   npm test, sync-shared:check and flow:check pass; a plugin change bumps its version in both manifests; READMEs match the behaviour.

Owner decides: money or paid services; anything public; deleting user data; security or privacy of user data; superseding a decision marked Decided-by: O; changing a filled field of this file. Everything else agents decide (skill `run`, `adr`).
