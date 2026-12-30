# Feature — shared-review-standard (lifecycle 4.1.0)

Problem: the reviewer checks request, rules, bugs and security, but not whether code is built properly. `engineering` even pushes against reusable domain layers ("abstraction on the third use"). Review never runs on Codex from Claude Code, patches get no design check, and review lessons are never applied.
Outcome: one review standard O never re-explains, the same on every project and every agent; Codex is one runner, not a requirement.

Done-checks:
1. Writer and reviewer read one standard (`engineering/standard.md`); review lenses in O's order: design, footprint, bugs, security, conformance.
2. Every finding has a fix; causes in how agents work come out as SYSTEM lines.
3. `scripts/review.js` runs the review on any stdin runner (Codex by default when installed); no runner → the `reviewer` agent, same text.
4. Patch track gets a design + footprint check when a runner exists.
5. SYSTEM lines become lessons; `dream` applies them as one PR with bloat guards, no one-by-one approval.

Not doing: a separate development agent (the main session is the developer; the gap was its standard). GitHub `@codex review` setup.
Decided-by: O approved the proposal 2026-12-30 ("One review standard for every project").
