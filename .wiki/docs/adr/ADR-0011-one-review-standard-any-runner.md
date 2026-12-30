# 0011 — One review standard, shared by writer and reviewer, run by any agent

Date: 2026-12-30 · Status: accepted · Decided-by: O
Supersedes: ADR-0010
Context: O wants one review she never re-explains, on every project, design first (existing infra, reusable domain layers, small footprint), then bugs, then security; Codex is a frequent reviewer but not the only one. Goal priorities: portability, token cost.
Decision: `engineering/standard.md` is the design bar both the writer and the `review` skill use. `scripts/review.js` builds one prompt from the skill, standard and checklist and pipes it to `review.runner` (default: Codex when installed); no runner → the `reviewer` agent, same text. Findings carry a fix; agent-caused patterns come out as SYSTEM lines that `dream` turns into rule changes, as one PR.
Options: per-artifact policy files and saved reports (ADR-0010) — more files to keep in sync, no design lens; Codex plugin commands — `/codex:review` takes no focus, `/codex:adversarial-review` only works inside Claude Code.
Evidence: openai/codex-plugin-cc README (2026-12-26); `codex exec` reads the prompt from stdin, read-only sandbox by default (learn.chatgpt.com non-interactive mode, 2026-12-30).
Against: a script adds a moving part per runner CLI. It stays one generic stdin pipe; the agent fallback needs nothing.
Revisit if: a runner can't take a stdin prompt, or the same Design finding repeats after its SYSTEM fix landed.
