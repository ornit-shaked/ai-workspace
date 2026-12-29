#!/usr/bin/env node
'use strict';
/**
 * prime — SessionStart digest (no LLM). Prints the board as the default branch has it,
 * the last history line and the always-on rules (plugin AGENTS.md, with the plugin path
 * filled in), as hook JSON: systemMessage for the user, additionalContext for the agent.
 *
 * Silent on `resume` (the session already has its context) and for worker sessions
 * (LIFECYCLE_ROLE=worker or .ai-workspace/role containing "worker").
 *   run.js [--text]   --text prints plain text (for /lifecycle:prime and hosts without hooks)
 */
const fs = require('fs');
const path = require('path');

const pluginRoot = path.resolve(__dirname, '..', '..');
const asText = process.argv.includes('--text');

/** Hook JSON from stdin; gives up after 500 ms so a stdin that never closes can't hold a session start. */
function hookInput() {
  if (asText || require('tty').isatty(0)) return Promise.resolve({});
  return new Promise((resolve) => {
    let data = '';
    const done = () => {
      clearTimeout(timer);
      process.stdin.pause();
      try {
        resolve(JSON.parse(data || '{}'));
      } catch {
        resolve({});
      }
    };
    const timer = setTimeout(done, 500);
    process.stdin.setEncoding('utf-8');
    process.stdin.on('data', (d) => (data += d));
    process.stdin.on('end', done);
    process.stdin.on('error', done);
  });
}

function isWorker(root) {
  if (process.env.LIFECYCLE_ROLE === 'worker') return true;
  try {
    return /worker/.test(fs.readFileSync(path.join(root, '.ai-workspace', 'role'), 'utf-8'));
  } catch {
    return false;
  }
}

function rules() {
  const text = fs.readFileSync(path.join(pluginRoot, 'AGENTS.md'), 'utf-8').replace(/\r\n/g, '\n');
  const body = text.slice(text.indexOf('\n## ') + 1); // drop the title block
  return body.split('${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}').join(pluginRoot).trim();
}

function lastHistoryLine(content) {
  const idx = content.search(/(^|\n)---\n/);
  const body = idx === -1 ? content : content.slice(idx).replace(/^\n?---\n/, '');
  const line = body.split('\n').find((l) => /^\d{4}-\d{2}-\d{2} \|/.test(l.trim()));
  return line ? (line.length > 180 ? line.slice(0, 177) + '...' : line.trim()) : '';
}

/** Rows of a pre-4.0 Features table, so older projects keep seeing their open features. */
function legacyFeatures(ws) {
  const m = ws.match(/<!-- lifecycle:features-begin -->\n([\s\S]*?)\n<!-- lifecycle:features-end -->/);
  if (!m) return [];
  const rows = m[1].split('\n').filter((l) => l.trim().startsWith('|')).slice(2);
  return rows
    .map((r) => r.split('|').slice(1, -1).map((s) => s.trim()))
    .filter((c) => c.length > 1 && /\*\*|[a-z]/.test(c[0]) && !c.slice(1).every((x) => x === '✅'))
    .map((c) => c[0].replace(/\*\*/g, '').split(' - ')[0].trim())
    .filter((n) => n && !n.startsWith('('));
}

function digest(root) {
  const lines = [];
  let c = null;
  let board, cfg;
  try {
    const { ctx, readShared } = require('../../lib/git');
    const { loadBoard } = require('../../lib/board');
    cfg = require('../../lib/config').load(root);
    c = ctx(root);
    const ws = readShared(c, cfg.files.board, { fetch: false });
    board = loadBoard(ws).items.filter(Boolean);
    const stale = Date.now() - cfg.staleDays * 864e5;
    const fmt = (i) => {
      const f = i.fields;
      const old = f.since && Date.parse(f.since) < stale ? ', stale' : '';
      return `  ${i.slug} (${i.track})${f.branch ? ` [${f.branch}${f.by ? ', ' + f.by : ''}${old}]` : ''}${f.next ? ' — ' + f.next : ` — ${i.title}`}`;
    };
    for (const [mark, label] of [['~', 'In progress'], ['?', 'Waiting on O'], [' ', 'Ready']]) {
      const g = board.filter((i) => i.mark === mark);
      if (g.length) lines.push(`${label}:`, ...g.slice(0, 12).map(fmt), ...(g.length > 12 ? [`  … ${g.length - 12} more (ws.js)`] : []));
    }
    const legacy = legacyFeatures(ws).filter((n) => !board.some((i) => i.slug === n));
    if (legacy.length) lines.push(`Older features table (not on the board yet): ${legacy.slice(0, 10).join(', ')}`);
    const last = lastHistoryLine(readShared(c, cfg.files.history, { fetch: false }));
    if (last) lines.push(`Last session: ${last}`);
    if (c.branch && c.branch !== c.base && c.branch !== 'HEAD') {
      const mine = board.find((i) => i.fields.branch === c.branch);
      lines.push(mine ? `You are on ${c.branch}: ${mine.slug}.` : `You are on ${c.branch} (not on the board).`);
    }
  } catch {
    board = [];
  }
  if (!lines.length) lines.push('Board empty.');
  const count = (m) => board.filter((i) => i.mark === m).length;
  return { lines, summary: `lifecycle: ${count('~')} in progress, ${count('?')} waiting on you, ${count(' ')} ready` };
}

/** The project's goal file (purpose, priorities, owner list), or a note to write it first. ≤1.5 KB. */
function goal(root) {
  let file = '.project-brain/goal.md';
  try {
    file = require('../../lib/config').load(root).files.goal;
    const raw = fs.readFileSync(path.join(root, file), 'utf-8').replace(/\r\n/g, '\n').replace(/<!--[\s\S]*?-->/g, '');
    const body = raw.split('\n').filter((l) => /^[A-Z][\w ]*:/.test(l.trim())).join('\n');
    if (!body || /<[^>]+>/.test(body)) {
      return `Goal (${file}) is empty. Draft it from what the repo already says (README, vision or roadmap, AGENTS.md, ADRs) and ask O only for what's missing, in one message. A new project starts there, then its founding ADRs (skill adr).`;
    }
    return `Goal (${file}):\n${body.length > 1536 ? body.slice(0, 1533) + '...' : body}`;
  } catch {
    return `No goal file (${file}). Before a trade-off, draft it from the repo and ask O only for what's missing.`;
  }
}

/** Learned preferences (instructions.md) without headers and template text, ≤2 KB. */
function instructions(root) {
  let raw = '';
  try {
    raw = fs.readFileSync(path.join(root, '.project-brain', 'memory', 'instructions.md'), 'utf-8').replace(/\r\n/g, '\n');
  } catch {
    return '';
  }
  const idx = raw.indexOf('\n---\n');
  const body = (idx === -1 ? raw : raw.slice(idx + 5)).split('\n').filter((l) => {
    const t = l.trim();
    return t && t !== '---' && !t.startsWith('*') && !t.startsWith('#');
  }).join('\n');
  return body.length > 2048 ? body.slice(0, 2045) + '...' : body;
}

hookInput().then((input) => {
  const root = process.cwd();
  if (input.source === 'resume' || isWorker(root)) process.exit(0);
  const d = digest(root);
  const prefs = instructions(root);
  const context = `Lifecycle digest (board from the default branch; \`ws.js\` refreshes it). Act on the user's message; if there is none, offer the in-progress or ready items.\n\n${goal(root)}\n\n${d.lines.join('\n')}\n\n${rules()}${prefs ? `\n\nLearned preferences (instructions.md, apply silently):\n${prefs}` : ''}`;
  const out = asText
    ? context
    : JSON.stringify({ systemMessage: d.summary, hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context } });
  process.stdout.write(`${out}\n`, () => process.exit(0));
});
