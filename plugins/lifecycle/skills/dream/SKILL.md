---
name: dream
description: Use when processing captured lessons from project inbox to route them to permanent destinations (preferences, rules, or backlog)
---

# Dream — Lesson Analyzer

Process captured lessons from `.project-brain/inbox/lessons.md` and route each to its permanent destination.

**Core principle:** Capture is fast and unstructured. Dream adds structure after the fact.

## Overview

Run it on its own branch (skill `run`, patch track): routed edits ship as one PR. Read the inbox as the default branch has it (`git show origin/HEAD:.project-brain/inbox/lessons.md`); board items go through `ws.js add`, processed lessons leave the inbox through `ws.js drop-lesson`. Never edit `lessons.md` in the branch.

A workflow that classifies lessons using a routing matrix, presents proposals for approval, applies approved changes, and archives processed lessons. Converts unstructured inbox entries into actionable preferences, rules, or backlog items.

## When to Use

**Symptoms:**
- Inbox has lessons (`YYYY-MM-DD | tag | …` lines in `.project-brain/inbox/lessons.md`)
- Need to decide where each lesson belongs (preferences, rules, or backlog)
- Want to capture learning without manual classification

**When NOT to use:**
- Inbox is empty
- Lessons are already classified and routed

## Quick Reference

| Lesson Pattern | Destination | Action |
|---|---|---|
| Recurring procedure (how to run/build/deploy/test) | `.project-brain/runbooks/<slug>.md` | Create runbook |
| Soft preference, correction, behavioral fix | `instructions.md` | Diff |
| Missing knowledge, project-specific rule | `CLAUDE.md` | Diff |
| Idea, not actionable | board: `ws.js add <slug> --track <t> --title "…"` | Route |
| Candidate artifact (command, skill, hook, rule, standard) | board: `ws.js add` | Recommend |
| Documentation: WHAT/HOW to use (for humans) | `README.md` (root or scoped) | Route |
| Documentation: HOW to work (for agents) | `CLAUDE.md` (root or scoped) | Route |
| Documentation: WHY decision made | `record-decision` skill (applies 3-part ADR filter) | Delegate |
| Plugin feedback (mentions plugin name or "plugin should/missing/needs") | Tag as `plugin-feedback:<plugin-name>` | Tag |
| Session-only note, one-off | Archive only | Discard |

**Routing rules:**
- Tag is a hint, not final decision — analyze content semantically
- **Scope:** If impacts one folder/module → scoped (e.g., `plugins/flutter-plugin/CLAUDE.md`). Else → root
- **ADR / rule candidates:** Delegate to `record-decision` skill with a decision brief (what · why · alternatives · scope). It applies the 3-part filter and writes if qualified. Do not write ADRs or rules directly from dream.
- **Plugin names:** Discover from `.ai-workspace/plugins/` directory (see Files to Read)
- **Uncertain:** Default to `instructions.md` (safer)

## Files to Read

| File | Purpose |
|---|---|
| `.project-brain/inbox/lessons.md` | Unprocessed lessons (primary input) |
| `.project-brain/memory/instructions.md` | Where to add preferences/corrections + check for duplicates |
| `.project-brain/runbooks/` (directory) | Where to create runbook files + check for duplicate how-tos |
| `CLAUDE.md` (project root) | Where to add hard rules/knowledge + check for duplicates |
| `ws.js` (board) | Check ready items for duplicate ideas/artifacts |
| `.ai-workspace/plugins/` (directory) | List directory to discover installed plugins (for plugin feedback detection) |

## Approval Flow

Process one lesson at a time. Present proposal with **semantic analysis** and routing decision, then wait for approval.

**Proposal format:**
```
**Lesson:** [original text]
**Tag:** [tag from inbox]
**Analysis:** [What is this about? Agent behavior, project fact, or future work?]
**Routing Decision:** → [destination] ([reason])
**Proposal:** [exact text to add, with section if applicable]
```

**User responses:**
- **y** — apply immediately
- **n** — reject, mark with `~` prefix (won't reappear)
- **edit** — user provides revised text, apply that instead
- **skip** — leave unprocessed for next run

**For diffs:** Show proposed line to add to `instructions.md` or `CLAUDE.md` with target section

**For backlog items:** Show entry format:
```
- [ ] **[type]** [goal] — [rationale]
  - Scope: project | global
  - Origin: YYYY-MM-DD | session-slug
```

**For howto / candidate / gap lessons:** Check `inbox/archive/` for similar past lessons. Only suggest creating a runbook, skill, hook, or rule when the same pattern appears in 2+ archived sessions. First occurrence → acknowledge and archive. The archive is the frequency counter — no separate tracking needed.

**For runbooks (howto):** Create a new file `.project-brain/runbooks/<slug>.md` with this structure:
```markdown
# <Title>

**When:** <one-line description of when to use this>

## Steps

1. <step>
2. <step>

## Notes

- <gotchas, flags, environment requirements>
```
Slug = lowercase-kebab-case derived from the procedure name (e.g., `run-python-app.md`).
Check existing runbooks first — if a similar one exists, propose updating it instead of creating a new file.

**For duplicates:** Alert user, ask if already tracked

## Duplicate Detection

Check all relevant destinations:
- `.project-brain/runbooks/` — check if a similar how-to runbook already exists
- the board (`ws.js`) — match on keywords, artifact type, goal
- `instructions.md` — check if similar preference/correction already exists
- `CLAUDE.md` — check if similar rule/knowledge already exists

If duplicate found, alert user and ask whether to:
- Skip (already covered)
- Refine existing entry
- Add anyway (different nuance)

## Archive Format

After processing a session block, move from `inbox/lessons.md` to `inbox/archive/YYYY-MM-DD.md` as a compact table:

```markdown
# Lesson Archive — YYYY-MM-DD

## Session: [session-slug] — [agent-name]

| # | Lesson | Tag | Action | Destination | Result |
|---|---|---|---|---|---|
| 1 | [summarized] | [tag] | [Diff/Recommend/Route/Discard] | [file or —] | [approved/rejected/skipped] |
```

Summarize, don't copy verbatim. Archive is write-only.

## Processing Steps

1. Read input files (Files to Read section)
2. **Discover installed plugins:** List `.ai-workspace/plugins/` directory (if exists) to know which plugins are available
3. Parse the inbox lines (`YYYY-MM-DD | tag | …`)
4. For each lesson:
   - **Analyze content** semantically (not just tag)
   - **Check for plugin feedback:** Does lesson mention an installed plugin name or contain plugin-related patterns?
   - **Determine destination** with reasoning (documentation type, scope, or plugin feedback)
   - **Check duplicates** in all relevant files
   - **Present proposal** with analysis and reasoning
   - **Wait for approval**
   - **Apply changes** if approved (or tag as `plugin-feedback:<plugin-name>`)
5. **Remove processed lessons:** `ws.js drop-lesson "<the exact line>"` for each
6. **Archive** processed block to `inbox/archive/YYYY-MM-DD.md`
7. Print summary: lessons processed, diffs applied, runbooks created, items added to backlog, plugin feedback tagged, discarded/duplicates

## Constraints

- Never auto-apply — always wait for approval
- One lesson at a time, concise proposals
- Archive is compact — summarize, don't copy verbatim
- Explain reasoning when uncertain
- If inbox empty, print "No lessons to process" and exit

## Common Mistakes

- **Summarizing workflow in description** — agents may follow description instead of reading full skill. Description = when to use only.
- **Auto-applying changes** — always present proposal and wait for approval first
- **Verbose archive entries** — summarize lessons, don't copy verbatim text
- **Tag-only routing** — must analyze lesson content, not just rely on tag hint
- **Leaving processed lessons in inbox** — remove from inbox after archiving
- **Skipping duplicate detection** — always check runbooks/, instructions.md and CLAUDE.md for similar content
- **Routing howto to instructions.md** — recurring procedures go to runbooks/, not instructions.md. Instructions is for preferences and corrections.
