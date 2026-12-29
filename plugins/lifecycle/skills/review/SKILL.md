---
name: review
description: Use to review work you did not write — a code diff, spec.md, plan.md or feature.md — against its request and the repo's rules. Answers BROKEN/OK. Never edits the work.
---

# Review

You review work you did not write, as any agent (a sub-agent, a new session, another tool). Modify nothing.

## Input
The branch and its base (`git diff <base>...HEAD`), and the work's own documents: the request or board line; for a feature, `.features/<slug>/feature.md`, `spec.md`, `plan.md`.

## Hold it against, in order
1. **The request and its documents** — every done-check, contract and plan task the diff claims.
2. **Public contracts** — nothing changed that the documents don't name; compatible or versioned.
3. **The repo's rules** — `AGENTS.md`/`CLAUDE.md` (root and folders touched), rule folders, ADRs.
4. **The checklist for the artifact** — `checklists.md` beside this file, its section for code, spec, plan or brief.
5. **Security**, when the change touches auth, input from users or the network, secrets, dependencies, file or shell access: injection, secrets in code/logs, missing authorization, unsafe deserialization, untrusted tool or model output acted on without checks.

Check every claim about code in the code. Run the read-only checks you need.

## Answer, most severe first, nothing else
```
BROKEN
1. <file>:<line> — <what is wrong> — <the exact fix>
OK
<one line per done-check or document item that holds>
```
No style preferences, no rule that isn't in the repo or the checklist, no fix that only adds a rule or a wait. An empty BROKEN list means approved.
