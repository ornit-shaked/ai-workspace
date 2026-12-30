# Review checklists

## Code
- Does what the request/plan task says, and nothing unrelated.
- Fixes the cause; a bug has a test that failed before the fix.
- Tests check real behaviour at the right scope; none weakened, skipped or edited only to pass.
- No N+1 work, unbounded growth, leaked listeners/subscriptions/handles, or blocking work on a hot or UI path.
- Errors handled where they can be acted on; none swallowed. Input validated at trust boundaries.
- Simplest design that works: no unused options; no layer with one user unless it is a domain primitive the goal or roadmap gives more consumers; reuses existing helpers.
- Refactoring limited to what the change needed, in its own commit.
- Docs, comments and examples changed with the code. No debug code, dead code or TODO without a board item.
- Meets the goal file's bar (lifetime, "Runs on", "Done means"), not only the narrow request.

## ADR
- Passes the gate (hard to reverse, surprising, real trade-off); no existing ADR already covers it.
- ≥2 real options with evidence (file:line, URL + date, measurement); a counter-argument; a "Revisit if".
- Fits the goal file and accepted ADRs, or supersedes one explicitly. Short format (`record-decision/policies/adr.md`).

## Spec
- Every done-check of the brief maps to a component.
- Every touched public contract has an exact shape and says new / changed / unchanged.
- Each decision has a reason and the option it beat; trade-offs with numbers where numbers decide; fits the goal file's priorities.
- Hard-to-reverse decisions have an ADR; none contradicts an accepted ADR without superseding it.
- Edge cases and errors listed with what the caller sees. Test seams named.
- Every exit code or error a contract returns names what the caller does next.
- No tasks, no restated brief, no code beyond signatures.

## Plan
- Every spec contract, edge case and done-check maps to a task.
- Tasks are one commit each with a provable done-check and a test scope.
- Order respects dependencies; each phase leaves the product working; risk first.
- `Independent: yes` only where tasks share no files.

## Brief
- Problem, outcome, 1-5 measurable done-checks, explicit "not doing".
- No HOW. The track is justified (size or a named risk flag).
