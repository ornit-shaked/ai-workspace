# Spec — shared-review-standard

## Self-review of the approved proposal (before building)
1. review.js only called Codex → made runner-agnostic: `review.runner` in `.ai-workspace/lifecycle.json` ("auto" default, "agent", or any command that reads the prompt on stdin).
2. "≤2 places" footprint rule would flag every normal feature → counts only repeated edits to existing files for one reason; new files and tests don't count.
3. Patch light review without a runner would add a sub-agent to the cheapest track → patch runs it only through a runner; otherwise the author's own diff read applies the same two lenses.
4. Wrap's "zero lessons by default" would drop SYSTEM lines → review lessons are always recorded.

## Contracts
- `skills/engineering/standard.md` (new): § Design. Read by `engineering` (writing) and `review` (checking).
- `skills/review/SKILL.md`: answer format gains a lens tag and a `SYSTEM` block. Empty BROKEN still means approved; callers that parse BROKEN/OK keep working.
- `scripts/review.js [--base <ref>] [--lens a,b] [--print]` (new). Exit 0 = its stdout is the review. 3 = no runner, or the runner failed → ask the `reviewer` agent (route.js prints this next to the step). 2 = usage or base not found → pass `--base`.
- `.ai-workspace/lifecycle.json`: optional `review.runner`. "auto" = `codex exec -` when `codex` is on PATH and the session is not Codex itself (a different model reviews), else exit 3; "agent" = always exit 3; other = shell command, prompt on stdin.

## Why a script and not a Codex-only plugin command
`/codex:review` takes no focus text; `/codex:adversarial-review` does, but only from Claude Code. A stdin prompt works with `codex exec -` (read-only sandbox by default), `claude -p`, or any CLI, from any host. The prompt embeds the skill, standard and checklist, so the runner needs nothing installed.

## Edge cases
No git repo or base not found → exit 2. Runner exits non-zero (auth, rate limit, sandbox) → exit 3, its stderr shown. Windows: runner and PATH check go through the shell (npm `.cmd` shims).
Tests: `--print` content, lens filter, runner via stdin; "agent", missing or failing runner → 3; unknown base → 2; auto uses codex from PATH except in a Codex session (CODEX_HOME alone isn't one).
