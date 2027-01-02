#!/usr/bin/env node
'use strict';
/**
 * guard — the fixed routine, enforced without an LLM (Claude Code hooks; local refs only, no network).
 *   PreToolUse (Bash): a commit on the default branch, or a push to it, is denied.
 *   Stop: holds the turn once (stop_hook_active) when
 *     - tracked files changed on the default branch,
 *     - a branch with commits has no board item, or
 *     - the branch has commits newer than its board item's `seen:` by more than nudgeMinutes.
 *   SessionEnd (/clear, exit, …): starts `ws.js checkpoint` in the background (the hook has 1.5 s),
 *     so the branch is pushed and the board shows where it stopped, with or without wrap.
 *   PreCompact: tells the compaction summary to keep the item, its note and its notes file.
 * Silent outside lifecycle projects (no board on the default branch) and for workers.
 */
const os = require('os');
const path = require('path');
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
const WS = `node "${path.resolve(__dirname, '..', 'scripts', 'ws.js')}"`;

/** The git commits and pushes a shell command runs, each with the directory it runs in (`cd x &&`, `git -C x`). */
function gitCalls(cmd, cwd) {
  const calls = [];
  let dir = cwd;
  for (const part of cmd.split(/&&|\|\||;|\||\n/)) {
    const p = part.trim().replace(/^[({]\s*/, '').replace(/^(?:env\s+|command\s+)?(?:\w+=\S*\s+)*/, '');
    const cd = /^cd\s+(["']?)([^"'\s)]+)\1\s*\)?$/.exec(p);
    if (cd) dir = path.resolve(dir, cd[2].replace(/^~(?=\/|$)/, os.homedir()));
    const g = /^git((?:\s+(?:-C\s+(["']?)[^"'\s]+\2|-c\s+\S+|--[\w-]+(?:=\S+)?))*)\s+(commit|push)\b(.*)$/.exec(p);
    if (!g) continue;
    const at = [...g[1].matchAll(/-C\s+(["']?)([^"'\s]+)\1/g)].pop();
    calls.push({ dir: at ? path.resolve(dir, at[2]) : dir, verb: g[3], args: g[4].replace(/[)}]\s*$/, '').trim().split(/\s+/).filter((a) => a && !a.startsWith('-')) });
  }
  return calls;
}

/** Whether this call lands work on the default branch of its repository. */
function toBase(call) {
  let c;
  try {
    c = ctx(call.dir);
  } catch {
    return null;
  }
  if (!readShared(c, config.load(c.cwd).files.board, { fetch: false }).includes('<!-- lifecycle:board-begin -->')) return null;
  const onBase = c.branch === c.base;
  if (call.verb === 'commit') return onBase ? c : null;
  const refs = call.args.slice(1); // after the remote
  if (!refs.length) return onBase ? c : null;
  return refs.some((r) => {
    const dst = r.replace(/^\+/, '').split(':').pop() || r.split(':')[0];
    return dst === c.base || dst === `refs/heads/${c.base}` || (onBase && (dst === 'HEAD' || dst === '@'));
  }) ? c : null;
}

input().then((ev) => {
  if (process.env.LIFECYCLE_ROLE === 'worker') process.exit(0);
  if (ev.hook_event_name === 'PreToolUse') {
    const hit = gitCalls(String((ev.tool_input || {}).command || ''), ev.cwd || process.cwd()).map(toBase).find(Boolean);
    if (!hit) process.exit(0);
    return out({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: `Work never lands on ${hit.base} directly in this project. Claim the work with ${WS} start <slug> --track <t> --title "<title>" (it opens a worktree from ${hit.base}); ship.js opens the PR; O merges.` } });
  }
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

  if (ev.hook_event_name === 'SessionEnd') {
    if (onBase) process.exit(0);
    const { spawn } = require('child_process');
    spawn(process.execPath, [path.resolve(__dirname, '..', 'scripts', 'ws.js'), 'checkpoint'], { cwd: c.cwd, detached: true, stdio: 'ignore', windowsHide: true }).unref();
    process.exit(0);
  }
  if (ev.hook_event_name === 'PreCompact') {
    const held = board.loadBoard(text).items.find((i) => i && i.fields.branch === c.branch);
    if (held) process.stdout.write(`Keep in the summary: this session works on board item ${held.slug} (branch ${c.branch}); next step on the board: ${held.fields.next || '-'}; after compaction run ${WS} notes ${held.slug} for O's notes.\n`);
    process.exit(0);
  }
  if (ev.hook_event_name !== 'Stop' || ev.stop_hook_active) process.exit(0);
  const block = (reason) => out({ decision: 'block', reason });
  if (onBase) {
    if (tryGit(['status', '--porcelain', '--untracked-files=no', '--', '.', ':(exclude).ai-workspace/plugins'], { cwd: c.cwd })) { // install bookkeeping is setup's
      return block(`Tracked files changed on ${c.base}. Work belongs on a claimed branch: ${WS} start <slug> --track <t> --title "<title>", then move the changes there (git stash; cd the worktree; git stash pop).`);
    }
    process.exit(0);
  }
  if (!c.branch || c.branch === 'HEAD') process.exit(0);
  const b = board.loadBoard(text);
  const item = b.items.find((i) => i && i.fields.branch === c.branch);
  const tipNow = Number(tryGit(['log', '-1', '--format=%ct'], { cwd: c.cwd }) || 0) * 1000;
  const finished = b.done.map((l) => board.parseLine(l)).find((d) => d && d.fields.branch === c.branch && tipNow < board.stamp(d.fields.done) + 864e5);
  if (!item && finished) process.exit(0); // finished work (e.g. squash-merged); later commits count as new work
  const ahead = Number(tryGit(['rev-list', '--count', `${c.remote ? `refs/remotes/${c.remote}/` : 'refs/heads/'}${c.base}..HEAD`], { cwd: c.cwd }) || 0);
  if (!item) {
    if (!ahead) process.exit(0);
    return block(`Branch ${c.branch} has ${ahead} commit(s) and no board item, so other agents can't see it. ${WS} start <slug> --track <t> --title "<title>" claims it here.`);
  }
  const tip = tipNow;
  const seen = board.stamp(item.fields.seen || item.fields.since);
  if (tip - seen <= cfg.nudgeMinutes * 6e4) process.exit(0);
  return block(`The board's note for ${item.slug} is older than your last commit, so the next session would resume from stale text. ${WS} next ${item.slug} "<exact next step>" updates it (or wait / release).`);
});
