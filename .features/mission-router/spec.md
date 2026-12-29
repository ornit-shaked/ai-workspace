# Spec — mission-router (lifecycle 4.0.0)

Goal: [feature.md](feature.md). User docs: [plugins/lifecycle/README.md](../../plugins/lifecycle/README.md).

## 1. Decisions

| # | Decision | Reason | Beat |
|---|---|---|---|
| D1 | Tracks patch / task / feature / spike, picked by a size rule the agent applies once (`tracks.json` `sizeRule`). | Cost follows size; no classify step or model call. | A classifier sub-agent per request. |
| D2 | `tracks.json` is data for people and tools: `route.js` prints a track, `flow.js` draws the viewer. Agents follow the printed checklist, not an interpreter. | Every host already runs instructions; an executor would re-implement the agent loop per host. | Graph + JSON Schema + resolver + overrides (spec v1). |
| D3 | Advisors (architect, product, qa, reviewer, researcher) replace owner gates; O decides only the list in `AGENTS.md`. | Work continues without O; decisions are logged with their source. | Owner flips every `_ok` gate. |
| D4 | Shared files (board, history, decisions, lessons) live on the default branch only; `ws.js` writes them with plumbing + compare-and-swap push, retrying on a lost race. | All worktrees and machines see one state; PRs never conflict on it; no checkout needed. | Per-branch copies (3.x); a separate state branch; an issue tracker (not portable offline). |
| D5 | A claim is board line `[~]` with branch, agent, date; another branch claiming it fails. Merge detection: PR merged (gh) or branch inside the default branch (`ws.js sync`). | Cheap, readable in any editor, works without GitHub. | Lock files; claim + done only (spec v1 D16) — `next:`/`[?]` added so O sees what waits on her. |
| D6 | Branches/worktrees: `ws.js start` opens `.worktrees/<slug>` from the default branch, or keeps the branch the host already gave (Claude/Codex/Cursor worktrees, cloud sessions). | Works with each host's own worktree feature. | Always creating our own worktree. |
| D7 | Tests run through `test.js` at the step's scope; output one line on green. | The main token sink was full suites after every edit. | A PreToolUse guard that blocks test commands (host-specific, blocks debugging). |
| D8 | Portability: skills follow Agent Skills (`SKILL.md`); advisors are markdown agents (Claude, Devin, Cursor read them) exported to Codex TOML; rules come from one `AGENTS.md` (Devin manifest, Claude prime hook, Codex `~/.codex/AGENTS.md`, Cursor User Rules). | One source, four hosts, user-level only. | Copying into each project (`.agents/`, kiddi-verse style). |
| D9 | No model per step; sub-agents inherit the session's model. | Model names differ per host; quality of approvals matters more than their cost; savings come from fresh small contexts. | Opus/Sonnet/Haiku per step (spec v1). |
| D10 | Drop the superpowers dependency; add `write-plan`, `engineering`, BROKEN/OK `review`. | Smaller skill list every session; works on hosts without superpowers. | Detecting Superpowers/Matt skill sets and preferring them. |

## 2. Contracts

- **Board line** (in `<!-- lifecycle:board-begin/end -->`): `- [m] **slug** (track) — title | key: value …`, m ∈ ` ~ ? x`, keys `branch by since next pr done`, slug `[a-z0-9][a-z0-9._-]{0,63}`. Done lines move to `lifecycle:done` (last 30). Unknown lines in the fence are kept.
- **Memory lines**: history and lessons newest first after the first `---`; decisions oldest first. `YYYY-MM-DD | …`.
- **Commits** by `ws.js`: `board: <op> <slug> [skip ci]` / `memory: <op> [skip ci]`, parent = remote tip.
- **`.ai-workspace/lifecycle.json`** (optional): `tests {<scope>: cmd with {tests}, map: [[regex, path]]}`, `advisors.<name>.sources`, `files.{board,history,decisions,lessons}`, `staleDays`.
- **Env**: `LIFECYCLE_ROLE=worker` (prime silent), `LIFECYCLE_AGENT` (board `by:`), `LIFECYCLE_BASE`, `LIFECYCLE_REMOTE`.

## 3. Edge cases

- Lost race → rebuild on the new tip (4 tries). Offline with a remote → refuse (never diverge). No remote → local CAS on the branch ref.
- Default branch checked out somewhere → fast-forwarded with `read-tree -m -u`. Edits to a shared file there: with a remote, the local branch stays behind (note); without one, `ws.js` refuses. Nothing is overwritten.
- Protected default branch → no retry; fails with the server's message. Allow the board commits or point `LIFECYCLE_BASE` elsewhere.
- Remote without the default branch yet → the first write creates it. Network calls never wait on a credential prompt.
- `start --no-worktree` on the default branch → refused. Code changes no test maps to → `test.js` runs `full`.
- Squash merge without `gh` → `ws.js done <slug>`.
- 3.x Features table → listed by prime, untouched; items join the board when claimed.

## 4. Cut from spec v1, and why

Graph interpreter, schema and per-project overrides (D2); generated per-project viewer (one shipped viewer suffices without overrides); skill-set detection and aliases (D10); per-step models (D9); test guard hook (D7); per-task sub-worktrees with sequential merges (hosts parallelise natively; plan marks `Independent` tasks); three sessions per feature (advisor approvals remove the waits; sessions end when they end, the board carries `next`).

## 5. Verification

`npm test` (`test/lifecycle.test.js`, 22 cases: board ops and CRLF, two-clone claim race, stale-view retry, branch never touched, no-remote mode, merge sync, protected branch, dirty default checkout, drop-lesson, route, tracks references, flow freshness, test.js mapping/fallback/red output, prime silence, late stdin and size, export overwrite safety). CI also runs `npm run flow:check`.
