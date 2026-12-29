# Review checklists

## Code
- Does what the request/plan task says, and nothing unrelated.
- Fixes the cause; a bug has a test that failed before the fix.
- Tests check real behaviour at the right scope; none weakened, skipped or edited only to pass.
- No N+1 work, unbounded growth, leaked listeners/subscriptions/handles, or blocking work on a hot or UI path.
- Errors handled where they can be acted on; none swallowed. Input validated at trust boundaries.
- Simplest design that works: no unused options, layers or abstractions with one user; reuses existing helpers.
- Refactoring limited to what the change needed, in its own commit.
- Docs, comments and examples changed with the code. No debug code, dead code or TODO without a board item.

## Spec
- Every done-check of the brief maps to a component.
- Every touched public contract has an exact shape and says new / changed / unchanged.
- Each decision has a reason and the option it beat; trade-offs with numbers where numbers decide.
- Edge cases and errors listed with what the caller sees. Test seams named.
- No tasks, no restated brief, no code beyond signatures.

## Plan
- Every spec contract, edge case and done-check maps to a task.
- Tasks are one commit each with a provable done-check and a test scope.
- Order respects dependencies; each phase leaves the product working; risk first.
- `Independent: yes` only where tasks share no files.

## Brief
- Problem, outcome, 1-5 measurable done-checks, explicit "not doing".
- No HOW. The track is justified (size or a named risk flag).
