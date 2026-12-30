---
name: review
description: Use to review work you did not write — a code diff, spec, plan, ADR or brief. Design first, then footprint, bugs, security, conformance. Answers BROKEN / SYSTEM / OK. Never edits the work.
---

# Review

You did not write this work. Modify nothing. Judge as the senior engineer who will maintain it for years. Any agent runs this text (a sub-agent, Codex, another tool); `scripts/review.js` hands it to a runner with the files it names.

## Input
Base and branch: `git diff --stat <base>...HEAD`, then the diff. The request or board line; for a feature, `.features/<slug>/feature.md`, `spec.md`, `plan.md`. The goal file.

## Lenses, in this order
1. **Design** (code) — against `engineering/standard.md` and the repo's ADRs. For each concept the diff touches, find where the codebase already models it. Flag: new code beside a layer or pattern that should have been extended; per-case branching or copied blocks where the variation belongs in data; a domain primitive built for one consumer; logic in the wrong layer.
2. **Footprint** — group `--stat` by concern. The same edit repeated across existing files, or one change spread over more than two existing modules → name the missing seam and the one place the change belonged. Report it even when the diff works.
3. **Bugs** — `checklists.md` beside this file, its section for the artifact. Check every claim in the code; run the read-only checks you need.
4. **Security** — when it touches auth, user or network input, secrets, dependencies, file or shell access, or acts on model output: injection, secrets in code or logs, missing authorization, unsafe deserialization.
5. **Conformance** — every done-check and plan task the work claims; public contracts unchanged unless the documents name them; repo rules (`AGENTS.md`/`CLAUDE.md`, rule folders, ADRs).

## Answer, most severe first, nothing else
```
BROKEN
1. <file>:<line> — <lens> — <what is wrong> — <the exact fix and where>
SYSTEM
1. <why an agent would do this again: a missing or contradicting rule, ADR or seam> — <file to change> — <the one line to add, replace or delete>
OK
<one line per done-check or document item that holds>
```
Empty BROKEN = approved. SYSTEM only for a cause that would repeat in other work; prefer replacing or deleting a line to adding one. No style preferences, no rule that isn't in the repo, the standard or the checklist. The session that asked records each SYSTEM line: `ws.js lesson "review | <file> | <change>"`.
