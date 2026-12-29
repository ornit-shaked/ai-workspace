---
name: adr
description: Use on an architectural question (where it lives, which technology, a boundary, a trade-off that's hard to undo) and at project start to write the founding ADRs from the goal. Checks existing ADRs first, decides with evidence, writes a short ADR, and goes to the owner only by the rule below.
---

# ADR — decide and record architecture

ADRs carry what the code can't show: why it is built this way. Agents read them before deciding, so the next agent follows the decision instead of re-deriving it. They live in `docs/adr/` (or `files.adr` in `.ai-workspace/lifecycle.json`); the entry test and format are in the `record-decision` skill's `policies/adr.md`.

## 1. Look first
Search ADRs, rules and the goal file (`.project-brain/goal.md` or `files.goal`) for the question.
- An `accepted` ADR covers it → follow it. Proposed ADRs are context, superseded ones history.
- It covers it but no longer fits (it forces extra layers, or its "Revisit if" came true) → don't build around it: go to 4 and supersede it, or escalate if it's the owner's.

## 2. Gate — does this need an ADR?
Apply the entry test (hard to reverse · surprising · real trade-off). Fails → decide in the spec, a rule or a code comment (`record-decision`), or do the obvious thing. Most questions stop here.

## 3. Research before deciding
- Drivers: the goal file's quality priorities, lifetime and constraints, in that order. A prototype and a product kept for years choose differently.
- ≥2 real options. For each: evidence — the code (file:line), official docs or benchmarks (URL + date), a measurement when cheap. Facts you can look up are never questions for O.
- The strongest argument against your pick, and why it doesn't win.
- A "Revisit if": an observable condition that would prove the decision wrong.
Evidence is thin or options are tied → run a short spike (researcher agents) before writing.

## 4. Write it
Next number in the folder's naming, short format, `Decided-by: agent`. Superseding: new ADR with `Supersedes: ADR-NNNN`, old one's status → `superseded by ADR-MMMM`. Wording fixes only → edit in place. A rule that follows from it goes in the rules, linking the ADR (never restating it).
Then the `architect` advisor checks it in a fresh context (no sub-agents: `run`'s separate-pass rule); you never approve your own ADR. `approved` → `Status: accepted`.

## 5. When it goes to O
Only when one of these holds; then `ws.js wait <slug> "<question + options + your pick>"`, write the ADR as `Status: proposed`, and continue with what doesn't depend on it:
- it contradicts or supersedes an ADR or owner decision marked `Decided-by: O` (ADRs with no `Decided-by` line are O's);
- it conflicts with the goal file, or needs it changed;
- it is on the goal file's "Owner decides" list (money, public, user data, …);
- after research and the architect's check, no option wins on the goal's top priority with evidence (tied).

When O answers: `Status: accepted` (or superseded) and `Decided-by: O`; record a standing rule from it with `ws.js decide`.

## Founding ADRs (project start)
When the goal file is filled and there are no ADRs: write the 3-8 decisions every later change depends on — architecture shape, stack and key libraries, data and persistence, where it runs and how it ships, testing strategy, plus any constraint the goal names. Same gate, research and check; one spike branch, one PR.
