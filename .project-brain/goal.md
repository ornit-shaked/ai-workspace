# Goal — ai-workspace

What agents can't read from the code: why this exists and what "good" means here. Every agent reads it at session start; trade-offs and ADRs follow it. Keep ≤25 lines.

Purpose:      O's plugins that make any coding agent work on her projects without her babysitting: right-sized lifecycle, advisor agents, shared board, project memory, Flutter scaffolding.
Success:      a new project gets the plugins and agents run end to end with few questions to O; no per-project copying or re-explaining.
Lifetime:     product maintained for years, used across all of O's projects.
Runs on:      Claude Code, Devin, Codex, Cursor; macOS, Windows, Linux; Node >=16, no install step.
Priorities:   portability across agents, token efficiency, correctness, simplicity, then features.
Constraints:  zero runtime dependencies in plugins; scripts for mechanical steps; agent-facing markdown minimal and exact; never copy plugin files into a project repo.
Not doing:    lock-in to one agent tool; per-project forks of plugin skills.
Done means:   npm test, npm run sync-shared:check and npm run flow:check pass; README and the plugin README match the behaviour.

Owner decides: money or paid services; anything public; deleting user data; security or privacy of user data; superseding a decision marked Decided-by: O; changes to this file. Everything else agents decide (skill `run`, `adr`).
