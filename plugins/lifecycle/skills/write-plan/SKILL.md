---
name: write-plan
description: Use when a feature's spec is approved and it needs an implementation plan (.features/<slug>/plan.md) — ordered small tasks with files, done-checks and test scope.
---

# Write plan

Input: `.features/<slug>/spec.md` (approved) and `feature.md`. Output: `.features/<slug>/plan.md`, ≤200 lines.

## Shape
```
# Plan — <slug>
Spec: spec.md · Phases end with: node <L>/scripts/test.js --scope full

## Phase 1 — <what is usable after it>
- [ ] 1.1 <task>. Files: <paths>. Done when: <check>. Tests: affected. Independent: yes|no
```

## Rules
- A task is one commit's worth: ≤~200 changed lines, one purpose, its own done-check that a script or test can prove.
- Order by dependency; each phase leaves the product working. Put risky or unknown work first.
- Every spec contract, edge case and done-check maps to at least one task; say which in the task line when not obvious.
- Mark `Independent: yes` only when the task shares no files with another open task in the phase (safe to run in parallel).
- Name the test scope per task; full suite only at phase ends.
- No code beyond signatures. No restating the spec — link to its section.

After writing: the `reviewer` (`review/checklists.md` § Plan), then the `architect` approves (`ws.js next <slug> "plan approved by architect"`), unless the plan needs O (see `run`).
