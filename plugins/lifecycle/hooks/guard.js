#!/usr/bin/env node
'use strict';
/**
 * guard — the fixed routine, enforced without an LLM (Claude Code hooks; local refs only, no network).
 *   PreToolUse (Bash): a commit on the default branch, or a push to it, is denied.
 *   Stop: holds the turn once (stop_hook_active) when
 *     - tracked files changed on the default branch,
 *     - a branch with commits has no board item, or
 *     - the branch has commits newer than its board item's `seen:` by more than nudgeMinutes.
 * Silent outside lifecycle projects (no board on the default branch) and for workers.
 */
const { ctx, tryGit, readShared } = require('../lib/git');
const board = require('../lib/board');
const config = require('../lib/config');

function input() {
  return new Promise((resolve) => {
    let d = '';
    const done = () => {
      clearTimeout(t);
      try {
        resolve(JSON.parse(d || '{}'));
      } catch {
        resolve({});
      }
    };
    const t = setTimeout(done, 500);
    process.stdin.setEncoding('utf-8');
    process.stdin.on('data', (x) => (d += x));
    process.stdin.on('end', done);
    process.stdin.on('error', done);
  });
}

const out = (o) => process.stdout.write(`${JSON.stringify(o)}\n`, () => process.exit(0));
const WS = 'node "${CLAUDE_PLUGIN_ROOT}/scripts/ws.js"'.replace('${CLAUDE_PLUGIN_ROOT}', require('path').resolve(__dirname, '..'));

input().then((ev) => {
  if (process.env.LIFECYCLE_ROLE === 'worker') process.exit(0);
  let c;
  try {
    c = ctx(ev.cwd || process.cwd());
  } catch {
    process.exit(0);
  }
  const cfg = config.load(c.cwd);
  const text = readShared(c, cfg.files.board, { fetch: false });
  if (!text.includes('<!-- lifecycle:board-begin -->')) process.exit(0); // not a lifecycle project
  const onBase = c.branch === c.base;

  if (ev.hook_event_name === 'PreToolUse') {
    const cmd = String((ev.tool_input || {}).command || '');
    const commit = /\bgit\s+(?:-C\s+\S+\s+)?commit\b/.test(cmd) && onBase;
    const push = /\bgit\s+(?:-C\s+\S+\s+)?push\b/.test(cmd) && (new RegExp(`[\\s:]${c.base}\\b`).test(cmd) || (onBase && !/\bpush\b.*\s[^-\s]\S*\s+\S/.test(cmd)));
    if (!commit && !push) process.exit(0);
    return out({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: `Work never lands on ${c.base} directly in this project. Claim the work with ${WS} start <slug> --track <t> --title "<title>" (it opens a worktree from ${c.base}); ship.js opens the PR; O merges.` } });
  }

  if (ev.hook_event_name !== 'Stop' || ev.stop_hook_active) process.exit(0);
  const block = (reason) => out({ decision: 'block', reason });
  if (onBase) {
    if (tryGit(['status', '--porcelain', '--untracked-files=no'], { cwd: c.cwd })) {
      return block(`Tracked files changed on ${c.base}. Work belongs on a claimed branch: ${WS} start <slug> --track <t> --title "<title>", then move the changes there (git stash; cd the worktree; git stash pop).`);
    }
    process.exit(0);
  }
  if (!c.branch || c.branch === 'HEAD') process.exit(0);
  const item = board.loadBoard(text).items.find((i) => i && i.fields.branch === c.branch && i.mark !== board.MARK.done);
  const ahead = Number(tryGit(['rev-list', '--count', `${c.remote ? `refs/remotes/${c.remote}/` : 'refs/heads/'}${c.base}..HEAD`], { cwd: c.cwd }) || 0);
  if (!item) {
    if (!ahead) process.exit(0);
    return block(`Branch ${c.branch} has ${ahead} commit(s) and no board item, so other agents can't see it. ${WS} start <slug> --track <t> --title "<title>" claims it here.`);
  }
  const tip = Number(tryGit(['log', '-1', '--format=%ct'], { cwd: c.cwd }) || 0) * 1000;
  const seen = Date.parse(item.fields.seen || item.fields.since || '') || 0;
  if (tip - seen <= cfg.nudgeMinutes * 6e4) process.exit(0);
  return block(`The board's note for ${item.slug} is older than your last commit, so the next session would resume from stale text. ${WS} next ${item.slug} "<exact next step>" updates it (or wait / release).`);
});
