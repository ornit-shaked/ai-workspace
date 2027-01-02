---
name: triage
description: Use when the board's inbox has drops (the session digest lists them) or O hands over notes, bugs or feedback — size each drop into a board item or route it to where it belongs, before taking new work.
---

# Triage — every drop ends on the board or in its place

`ws.js` = the board script (the digest prints its path). Drops are `[.]` lines; O and agents add them with `ws.js inbox "<text>"`. For each, oldest first:

| The drop is | Do |
|---|---|
| Work (bug, change, feature, question) | Size it (`route.js` size rule), then `ws.js add <slug> --track <t> --title "<short title>"`. Depends on other work → `ws.js set <slug> --after <other>`; on something outside → `--waits "<what, until when>"`; urgent → `--before <first ready item>` |
| More detail for an existing item (feedback, a repro, a wish) | `ws.js note <item> "<the drop, verbatim>"`, then `ws.js drop <slug>` |
| A duplicate | `ws.js drop <slug>` |
| A standing decision by O | `ws.js decide "<area> \| <decision>"`, then drop |
| How agents should work | `ws.js lesson "triage \| <lesson>"`, then drop |
| For another project | leave it; tell O in one line which project |
| Unclear | ask the `product` advisor; still unclear → leave it and ask O in one line |

- Keep O's words: the title may shorten, the note keeps them whole.
- Several drops about one thing (a feedback batch) → one item, the rest as its notes.
- Triage writes only the board and its memory files; it builds nothing.
