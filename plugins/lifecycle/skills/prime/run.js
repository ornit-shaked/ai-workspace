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

const GOAL_TEMPLATE = path.join(pluginRoot, 'skills', 'setup', 'templates', 'project', '.project-brain', 'goal.md');

/** `Field: value` lines of a goal file; indented lines continue the previous field; placeholder-only values dropped. */
function goalFields(text) {
  const fields = [];
  for (const raw of text.replace(/\r\n/g, '\n').replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    const line = raw.replace(/^\s*[-*]\s+/, '').replace(/\*\*/g, '');
    const m = /^([\p{L}][\p{L}\p{N} _-]{0,29}):\s*(.*)$/u.exec(line.trim());
    if (m && !/^\s/.test(raw)) fields.push({ name: m[1], value: m[2].trim() });
    else if (/^\s+\S/.test(raw) && fields.length) fields[fields.length - 1].value += ` ${raw.trim()}`;
  }
  return fields.filter((f) => f.value && !/^<[^>]*>$/.test(f.value));
}

function capBytes(text, max) {
  if (Buffer.byteLength(text) <= max) return text;
  let out = text;
  while (Buffer.byteLength(out) > max - 3) out = out.slice(0, -1);
  return `${out}...`;
}

/** The goal file's fields (≤1.5 KB), always with an owner list; a note when fields are missing. */
function goal(root) {
  let file = '.project-brain/goal.md';
  let fields = [];
  try {
    file = require('../../lib/config').load(root).files.goal;
    fields = goalFields(fs.readFileSync(path.join(root, file), 'utf-8'));
  } catch {
    // missing file: fall through to the note
  }
  const isOwner = (f) => /^owner decides$/i.test(f.name);
  let owner = fields.find(isOwner);
  if (!owner) {
    try {
      owner = goalFields(fs.readFileSync(GOAL_TEMPLATE, 'utf-8')).find(isOwner);
    } catch {
      owner = null;
    }
  }
  const filled = fields.filter((f) => !isOwner(f));
  const line = (f) => `${f.name}: ${f.value}`;
  const ownerLine = owner ? `\n${line(owner)}` : '';
  const note = filled.length < 3
    ? `\nGoal not filled (${file}). Before the first trade-off or ADR, draft it from the repo (README, vision or roadmap, AGENTS.md, ADRs) and ask O only for what's missing, in one message. Never hold the user's request for it.`
    : '';
  return `Goal (${file}):\n${capBytes(filled.map(line).join('\n'), 1536 - Buffer.byteLength(ownerLine))}${ownerLine}${note}`;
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
