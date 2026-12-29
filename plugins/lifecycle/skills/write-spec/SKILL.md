---
name: write-spec
description: Use when a feature-track item has its brief and needs the design spec (.features/<slug>/spec.md) — contracts, data, edge cases, trade-offs, test seams. Not for WHY, tasks or code.
---

# Write spec

Input: `.features/<slug>/feature.md`, the goal file, the code it touches, the repo's ADRs and rules. Output: `.features/<slug>/spec.md`, ≤300 lines. Scale it to the feature: a section with nothing to say is left out.

## Contains
- **Design:** components, responsibilities, data flow (ASCII is fine). Where each piece lives and why there.
- **Contracts:** every public surface touched (API, CLI, schema, file format, event) with its exact shape; internal interfaces with signatures. Mark each as new, changed (compatible?) or unchanged.
- **Data:** models, storage, migrations and how they roll back.
- **Requirements:** functional (each testable) and the non-functional ones that matter here: latency, memory, cost, security, offline, accessibility. Numbers where a number decides the design.
- **Edge cases and errors:** what can fail, what the user or caller sees.
- **Test seams:** where the behaviour is checked; prefer existing seams to new ones.
- **Decisions:** each with its one-line reason and the option it beat. One that passes the ADR gate → an ADR (skill `adr`), linked from here.
- **Goal fit:** which goal-file priorities and constraints shaped the design.

## Rules
- Facts you can look up (code, docs) are yours to find, never questions for O.
- Link to the brief; don't restate it. No task lists (plan owns them), no code beyond signatures.
- A design question → `architect` advisor; scope → `product`.
- Then the `reviewer` (`review/checklists.md` § Spec), then the `architect` approves (`ws.js next <slug> "spec approved by architect"`) unless the spec needs O (see `run`).
