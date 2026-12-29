# ADR Policy

Audience: agents first, then humans. Deciding an ADR (research, gate, escalation): skill `adr`. This file is the entry test and the format.

## Entry test
All three true, else it is not an ADR (use a rule, a spec line, a code comment, or nothing):
1. **Hard to reverse** — changing your mind later costs real time.
2. **Surprising without context** — a reader of the code would ask "why this way?".
3. **A real trade-off** — genuine alternatives, one picked for reasons.

Qualifies: architectural shape; integration between parts; technology with lock-in (database, auth, deploy target — not every library); boundaries and ownership; deliberate deviations from the obvious path or a project rule; constraints not visible in code; non-obvious rejected alternatives.

## Format
In `files.adr` (default `docs/adr/`), following the folder's existing naming, else `NNNN-slug.md`; next number. ≤15 lines; one line per field; omit a field with nothing to say.

```md
# NNNN — <the decision as a short sentence>

Date: YYYY-MM-DD · Status: proposed | accepted | superseded by NNNN · Decided-by: agent | O
Supersedes: NNNN (when it does)
Context: <the force behind it; the goal priority or constraint it serves>
Decision: <what we do, 1-2 sentences>
Options: <A — why not>; <B — why not>
Evidence: <file:line · URL (date) · measurement>
Against: <strongest counter-argument, and why it doesn't win>
Revisit if: <observable condition that would make this wrong>
```

## Rules
- Accepted ADRs bind; proposed are context; superseded are history.
- The ADR holds the decision in force. Decision changed → a new ADR that supersedes it. Wording only → edit in place; git is the changelog.
- One decision, one ADR. A rule that follows from it states the "what" and links here.
- Deviating from a project rule requires an ADR.
