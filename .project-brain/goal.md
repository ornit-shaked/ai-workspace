# Goal — ai-workspace

Why this exists and what "good" means here, which agents can't read from the code. Printed at every session start. One line per field.

Purpose:      O's plugins that let any coding agent run her projects without babysitting: lifecycle (tracks, advisors, shared board, goal, ADRs, memory) and flutter (Flutter/Flame/Rive setup and rules). Used daily in kiddi-verse.
Success:      a new project gets the plugins and agents run end to end with few questions to O; no per-project copying or re-explaining.
Lifetime:     product maintained for years, used across all of O's projects.
Runs on:      Claude Code and Devin (plugins; Devin Cloud needs manual setup), Codex and Cursor (export); O works on Windows (autocrlf), also macOS and Linux; Node >=16, no install step.
Priorities:   portability across agents, token cost (usage dashboards flagged long subagent-heavy sessions), correctness, simplicity, then features.
Constraints:  zero runtime dependencies in plugins; scripts for mechanical steps; agent-facing markdown minimal and exact; never copy plugin files into a project repo; reuse maintained upstream (flutter/agent-plugins, dart-lang/skills), own only coordination, project knowledge and what upstream lacks; session-start hooks fast and silent on failure; CRLF-safe file edits.
Not doing:    lock-in to one agent tool; per-project forks of plugin skills.
Done means:   npm test, npm run sync-shared:check and npm run flow:check pass; a plugin change bumps its version in both manifests; README and the plugin README match the behaviour.

Owner decides: money or paid services; anything public; deleting user data; security or privacy of user data; superseding a decision marked Decided-by: O; changing a filled field of this file. Everything else agents decide (skill `run`, `adr`).
