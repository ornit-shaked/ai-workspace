---
name: write-feature
description: Use when a feature-track item needs its brief (.features/<slug>/feature.md) — problem, outcome, done-checks, out of scope. Not for HOW, tasks or code.
---

# Write feature brief

Output: `.features/<slug>/feature.md`, ≤20 lines, on the mission branch.

```
# <title>
Problem:   <who hurts and how, 1-3 lines>
Outcome:   <what is true when it ships>
Done when: 1. <check a script, test or person can verify>
           2. …  (1-5 checks)
Not doing: <explicit boundaries>
Risk:      <the risk flags that made this a feature, or "size">
Open:      <questions; each goes to the product advisor before O>
```

- No HOW: no architecture, stack, files or tasks (spec and plan own those).
- Every done-check is measurable. "Works well" is not a check.
- Missing WHY → ask the `product` advisor; O only for what it can't settle (`ws.js wait`).
- Then the `reviewer` (`review/checklists.md` § Brief). No separate approval: the brief is approved with the spec.
