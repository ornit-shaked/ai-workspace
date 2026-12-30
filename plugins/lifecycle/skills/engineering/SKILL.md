---
name: engineering
description: Use when writing, changing or reviewing code. The judgment of a senior engineer — trade-offs (speed, memory, cost, simplicity), refactor or not, tests, scope — as a short checklist.
---

# Engineering standard

Own the result end to end: correct, simple, maintainable, efficient in time and memory, no churn. Write to `standard.md` beside this file: it is what the reviewer checks first.

## Before coding
- Restate the goal in one line and the check that proves it. Unclear → ask the advisor, not O.
- Read the code you will change and its callers; follow the patterns already there. Search before writing a helper; reuse beats a new one.
- Read the goal file: its priorities, lifetime and "Runs on" set the bar. A product kept for years and deployed widely needs clean boundaries, tests and docs even when a shortcut would ship faster; a throwaway prototype doesn't.
- Pick the simplest design that meets that bar. Name the trade-off (speed vs memory vs readability vs time to ship) when there is a real one, in one line in the PR or spec. Hard to reverse → skill `adr`.

## While coding
- Smallest change that fixes the cause, not the symptom. No speculative options, layers or config "for later".
- Abstraction: on the third real use, or at once for a domain primitive the goal or roadmap already gives a second consumer. Otherwise duplication is cheaper than the wrong abstraction.
- Refactor only what blocks or risks this change ("make the change easy, then make the easy change"), in its own commit. A wider refactor is a new board item, not a detour.
- Performance: know the hot path. No N+1 queries, no work inside loops that can be hoisted, no unbounded growth (lists, caches, listeners, subscriptions — release them). Don't optimise cold code without a measurement.
- Errors: handle them at the boundary that can act on them; never swallow them. Validate input at trust boundaries; no secrets in code or logs.
- Public contracts (APIs, schemas, file formats) change only with the owner's say-so; keep them backward compatible or version them.
- Tests: a bug gets a failing test first. A test checks behaviour a user or caller relies on, never implementation trivia; never edit a test only to make it pass.
- Docs and comments change in the same commit as the code they describe. Comments say why, not what.

## Before you call it done
- Re-read the whole diff: nothing unrelated, no debug code, no dead code, names say what things are.
- Tests at the step's scope are green; you can say what each new test protects.
- Could a newcomer change this safely next month? If not, simplify or note the trap where it lives.
