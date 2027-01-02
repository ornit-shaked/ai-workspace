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

/** Who this session is and what it does next, in a few lines; the full board and recent merges stay behind commands. */
function digest(root) {
  const lines = [];
  let groups = null;
  try {
    const { ctx, readShared } = require('../../lib/git');
    const board = require('../../lib/board');
    const cfg = require('../../lib/config').load(root);
    const c = ctx(root);
    const ws = readShared(c, cfg.files.board, { fetch: false });
    const b = board.loadBoard(ws);
    const g = require('../../lib/view').classify(c, cfg, b);
    groups = g;
    const role = process.env.LIFECYCLE_ROLE || '';
    lines.push(`You are ${require('../../lib/agent').agentName()}${role ? ` (${role})` : ''}. Board on ${c.base}: ${counts(g)}. Full board: \`ws.js\`; merged lately: \`ws.js recent\`.`);
    const mine = c.branch && c.branch !== c.base && b.items.find((i) => i && i.fields.branch === c.branch);
    if (mine) lines.push(`You hold ${mine.slug} (${mine.track}) on ${c.branch}: ${mine.fields.next || mine.title}. O's notes: \`ws.js notes ${mine.slug}\`.`);
    else {
      if (g.inbox.length) lines.push(`Inbox: ${g.inbox.length} drop(s); skill \`triage\` first.`);
      const next = g.startable[0];
      lines.push(next ? `Next for you: ${next.slug} (${next.track}) — ${next.title}. \`ws.js take\` claims it.` : `Nothing can start now${g.blocked.length ? ` (${g.blocked.map((i) => `${i.slug}: ${board.blocker(b, i)}`).slice(0, 3).join('; ')})` : ''}.`);
      if (c.branch && c.branch !== c.base && c.branch !== 'HEAD') lines.push(`You are on ${c.branch}, which has no board item.`);
    }
    const legacy = board.legacyOpen(ws).length;
    const launcher = readShared(c, require('../../lib/routine').LAUNCHER, { fetch: false });
    if (legacy || !launcher) lines.push(`Not migrated to lifecycle 4.2${legacy ? ` (${legacy} open lines in old sections)` : ''}: run \`ws.js migrate\` once.`);
  } catch {
    lines.push('No board here (not a git repository with lifecycle).');
  }
  return { lines, summary: `lifecycle: ${groups ? counts(groups) : 'no board'}` };
}

function counts(g) {
  return `${g.inProgress.length} in progress, ${g.waiting.length} waiting on O, ${g.startable.length} can start, ${g.blocked.length} blocked, ${g.inbox.length} in the inbox`;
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

/** The goal file by path, with its owner list (always) and a note when it isn't filled; its fields stay in the file. */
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
  const filled = fields.filter((f) => !isOwner(f)).length >= 3;
  const note = filled ? '' : ' Not filled: before the first trade-off or ADR, draft it from the repo and ask O only for what is missing, in one message; never hold the user\'s request for it.';
  return `Goal: ${file}; read it before a trade-off or ADR.${note}${owner ? `\nOwner decides: ${capBytes(owner.value, 600)}` : ''}`;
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

/** A lifecycle project: the board fence on the default branch, or in the checkout before its first commit. */
function hasBoard(root) {
  try {
    const { ctx, readShared } = require('../../lib/git');
    const cfg = require('../../lib/config').load(root);
    const c = ctx(root);
    const local = path.join(c.cwd, cfg.files.board);
    return [readShared(c, cfg.files.board, { fetch: false }), fs.existsSync(local) ? fs.readFileSync(local, 'utf-8') : ''].some((t) => t.includes('<!-- lifecycle:board-begin -->'));
  } catch {
    return false;
  }
}

hookInput().then((input) => {
  const root = process.cwd();
  if (input.source === 'resume' || isWorker(root) || !hasBoard(root)) process.exit(0);
  const d = digest(root);
  const prefs = instructions(root);
  const context = `Lifecycle digest. Act on the user's message as a board item (skill \`run\`); with none, continue your item or \`ws.js take\`.\n${d.lines.join('\n')}\n${goal(root)}\n\n${rules()}${prefs ? `\n\nLearned preferences (instructions.md, apply silently):\n${prefs}` : ''}`;
  const out = asText
    ? context
    : JSON.stringify({ systemMessage: d.summary, hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context } });
  process.stdout.write(`${out}\n`, () => process.exit(0));
});
