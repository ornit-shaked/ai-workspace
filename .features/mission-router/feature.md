# Goal — mission-router (shipped as lifecycle 4.0.0)

Problem:   Every change ran the same feature → spec → plan ceremony, agents asked O at every gate, and parallel agents in separate worktrees each edited their own work-state.md, so none knew what the others held. Advisor skills were copied and re-explained per project.
Outcome:   lifecycle sizes each piece of work and runs only that track; advisor agents answer before O is asked; one board on the default branch shows who works on what; the same plugin works from Claude Code, Devin, Codex and Cursor.
Done when: 1. `route.js <track>` prints each track; `docs/flow.html` is drawn from the same `tracks.json` and CI fails when stale.
           2. `ws.js start` from two clones on one item: the second fails; board writes never land in a branch (tests).
           3. Advisors architect, product, qa, reviewer, researcher ship in the plugin and export to Codex and Cursor.
           4. No hard dependency on superpowers.
Not doing: a graph interpreter, per-project overrides, skill-set detection, per-step model choice, a hook that blocks test commands, per-task sub-worktrees (see spec §Cut).
Track:     feature — new public contracts (board format, scripts) for every project that installs lifecycle.

Design: [spec.md](spec.md) · Flow: [../../plugins/lifecycle/docs/flow.html](../../plugins/lifecycle/docs/flow.html)
