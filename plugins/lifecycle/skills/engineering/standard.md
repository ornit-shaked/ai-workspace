# Standard — what "built properly" means

Shared by the writer (skill `engineering`) and the reviewer (skill `review`). The project's ADRs and `AGENTS.md` add its own architecture on top.

## Design
- Extend the existing infrastructure. A new mechanism beside an existing one needs a reason in the PR, or an ADR.
- Variation lives in data, config or a strategy, never in per-case ifs or type switches in shared code.
- One cause, one fix: a bug in shared behaviour is fixed in the shared layer and fixes every user of it.
- Domain primitives (what the product counts, records or reacts to) get their own layer with a stable API, shaped for every consumer the goal or roadmap names, not only the first. Not for imagined ones.
- Dependencies point inward: UI → state/app → domain → data. No domain rules in UI.
- Footprint: the same kind of edit repeated across existing files, or one behaviour change spread over more than two existing modules, means a missing seam. Add the seam in its own refactor commit, then make the change. New files and tests don't count.
