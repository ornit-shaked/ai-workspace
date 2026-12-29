# AI Workspace

A plugin marketplace for Claude Code and Devin (Codex and Cursor via an export script) — a right-sized lifecycle with advisor agents and one shared board, project memory, and Flutter project scaffolding.

## Quick Start

### Claude Code
```bash
# Add the marketplace
claude plugin marketplace add https://github.com/ornit-shaked/ai-workspace

# Install a plugin
claude plugin install lifecycle@ornit-workspace
claude plugin install flutter@ornit-workspace

# Update to the latest version later
claude plugin update lifecycle
```

### Devin CLI
```bash
# Install individual plugin
devin plugins install "https://github.com/ornit-shaked/ai-workspace.git#plugins/lifecycle"

# Or install all plugins at once
devin plugins install oshaked/ai-workspace
```

**Supported environments:**
- ✅ Devin CLI (auto-scaffolds on first session)
- ✅ Devin Desktop (auto-scaffolds on first session)
- ✅ Claude Code (auto-scaffolds on first session)
- ⚠️ Devin Cloud (requires manual `/<plugin>:setup` skill)

Each plugin auto-installs its extra gap that not supported by official plugin on `SessionStart` via its `setup` skill — no separate CLI step needed.

---

## Available Plugins

| Plugin | Purpose | Key Skills | Docs |
|--------|---------|-------------|------|
| **lifecycle** | Size-based tracks (patch/task/feature/spike), advisor agents, shared board on the default branch, project memory | `/lifecycle:run`, `/lifecycle:engineering`, `/lifecycle:ship`, `/lifecycle:review`, `/lifecycle:wrap` · [flow](plugins/lifecycle/docs/flow.html) | [README](plugins/lifecycle/README.md) |
| **flutter** | Flutter project bootstrap | Bloc/Cubit, Freezed, flavors, ADRs, folder structure | [README](plugins/flutter/README.md) |

`brain` was merged into `lifecycle` 3.0.0. Upgrading: [UPGRADE-3.0.md](plugins/lifecycle/UPGRADE-3.0.md).

---

## What Each Plugin Does

### lifecycle
**Manages:** how work runs (tracks sized to the change), who decides (advisor agents before you), who works on what (one board on the default branch), project memory.
**Installs:** `work-state.md`, `.project-brain/` (history, instructions, owner decisions, lessons), `.features/`.

**You get:**
- A one-line bug runs as a patch: no documents, no sub-agents, affected tests only. A feature gets brief → spec → plan, each reviewed and approved by the `architect` advisor.
- Advisors `architect`, `product`, `qa`, `reviewer`, `researcher`; you get only the decisions that are yours.
- `ws.js`: claim, progress, questions for you and PRs on one board every agent and worktree sees.
- Scripts for the mechanical steps (board, tests at a scope, PR) — no tokens.
- Codex and Cursor support through `scripts/export.js`.

**[Read more →](plugins/lifecycle/README.md)** · **[See the flow →](plugins/lifecycle/docs/flow.html)**

---

### flutter
**Manages:** Flutter project bootstrap with architectural decisions
**Installs:** ADRs, rules, folder structure, dependencies
**Upstream:** Auto-installs `flutter/agent-plugins`, `dart-lang/skills`, Flutter MCP

**You get:**
- Bloc/Cubit state management (overrides Flutter default)
- Freezed everywhere (models, states, events)
- very_good_analysis linting
- 3 flavors (dev/staging/prod)
- Layered folder structure + ADRs

**[Read more →](plugins/flutter/README.md)**

---

## Plugin Responsibilities

| What | lifecycle | flutter |
|------|-----------|---------|
| **Memory** | ✅ | — |
| **Learning** | ✅ | — |
| **Tracks & advisors** | ✅ | — |
| **Shared board** | ✅ | — |
| **PRs** | ✅ | — |
| **Bootstrap** | — | ✅ |

---

## After Installation

**1. Check the tracking file:**

Each plugin writes `.ai-workspace/plugins/<name>.md` on first install — this is what `setup` checks to avoid reinstalling every session.

**2. Start using skills:**
- `/lifecycle:prime` — Session start (also runs automatically): the board, last session, rules
- `/lifecycle:run` — size a piece of work and follow its track
- `/lifecycle:wrap` — Session end

See each plugin's README for detailed usage.

---

## For Plugin Developers

Each plugin lives in `plugins/<name>/` in the official Claude Code / Devin plugin format:
- `.claude-plugin/plugin.json`, `.devin-plugin/plugin.json` — plugin manifests
- `hooks/hooks.json` — `SessionStart` hook that runs `skills/setup/script.js`
- `skills/setup/` — `manifest.json` (files/dirs to create) + `script.js` (thin wrapper around the shared installer) + `templates/`
- `skills/<name>/SKILL.md` — one skill per capability
- `lib/installer.js` — vendored copy of `plugins/_shared/installer.js` (see below)
- `README.md`, `AGENTS.md` — user-facing docs + always-on agent rule

### Shared installer

The installer core lives once, at `plugins/_shared/installer.js`. Each plugin's `lib/installer.js` is a **generated vendored copy** (symlinks don't survive on Windows). Never edit a plugin's `lib/installer.js` directly — edit `plugins/_shared/installer.js` and run:

```bash
npm run sync-shared        # regenerate all vendored copies
npm run sync-shared:check  # verify they're in sync (CI)
```

See existing plugins for examples.

---

## License

MIT
