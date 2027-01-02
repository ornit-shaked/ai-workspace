'use strict';
/**
 * Git helpers for shared state. Shared files are changed with plumbing, straight on the
 * default branch: build a commit on top of the branch tip, then move the branch with a
 * compare-and-swap (`update-ref <new> <old>`) or a non-forced push. A lost race retries
 * from the new tip, so two agents can never overwrite each other's board change.
 * Nothing here checks out a branch or touches a working tree, except to fast-forward a
 * checkout of the default branch whose copy of the file is clean.
 * An edit re-checks every condition it relies on from its own `before` text: anything decided
 * before updateShared is stale on a retry.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

function git(args, opts = {}) {
  const out = execFileSync('git', args, {
    cwd: opts.cwd || process.cwd(),
    encoding: 'utf-8',
    input: opts.input,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...(opts.env || {}) },
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: opts.timeout || 60000,
  });
  return opts.raw ? out : out.replace(/\n$/, '');
}

function tryGit(args, opts) {
  try {
    return git(args, opts);
  } catch {
    return null;
  }
}

function ctx(cwd = process.cwd()) {
  const top = tryGit(['rev-parse', '--show-toplevel'], { cwd });
  if (!top) throw new Error('not inside a git repository');
  const remotes = (tryGit(['remote'], { cwd }) || '').split('\n').filter(Boolean);
  const remote = process.env.LIFECYCLE_REMOTE || (remotes.includes('origin') ? 'origin' : remotes[0] || null);
  return { cwd: top, remote, base: defaultBranch(top, remote), branch: tryGit(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: top }) };
}

function defaultBranch(cwd, remote) {
  if (process.env.LIFECYCLE_BASE) return process.env.LIFECYCLE_BASE;
  if (remote) {
    const head = tryGit(['symbolic-ref', '--short', `refs/remotes/${remote}/HEAD`], { cwd });
    if (head) return head.slice(remote.length + 1);
  }
  for (const b of ['master', 'main']) if (tryGit(['rev-parse', '--verify', '-q', `refs/heads/${b}`], { cwd })) return b;
  for (const b of ['master', 'main']) if (remote && tryGit(['rev-parse', '--verify', '-q', `refs/remotes/${remote}/${b}`], { cwd })) return b;
  return 'master';
}

/** Fetch the default branch: 'ok' | 'missing' (remote has no such branch yet) | 'offline' | 'none' (no remote). */
function fetchState(c) {
  if (!c.remote) return 'none';
  try {
    git(['fetch', '-q', c.remote, `+refs/heads/${c.base}:refs/remotes/${c.remote}/${c.base}`], { cwd: c.cwd, timeout: 30000 });
    return 'ok';
  } catch (e) {
    return /couldn't find remote ref/i.test(String(e.stderr || '')) ? 'missing' : 'offline';
  }
}

function fetchBase(c) {
  return fetchState(c) === 'ok';
}

function baseRef(c) {
  if (c.remote && tryGit(['rev-parse', '--verify', '-q', `refs/remotes/${c.remote}/${c.base}`], { cwd: c.cwd })) {
    return `refs/remotes/${c.remote}/${c.base}`;
  }
  return `refs/heads/${c.base}`;
}

function showFile(c, ref, file) {
  return tryGit(['show', `${ref}:${file}`], { cwd: c.cwd, raw: true }) ?? '';
}

/** Read a shared file as the default branch has it (fetching first when online). */
function readShared(c, file, { fetch = true } = {}) {
  if (fetch) fetchBase(c);
  return showFile(c, baseRef(c), file);
}

function isAncestor(c, a, b) {
  try {
    git(['merge-base', '--is-ancestor', a, b], { cwd: c.cwd });
    return true;
  } catch {
    return false;
  }
}

/** The worktree that has the default branch checked out, if any. */
function defaultCheckout(c) {
  const list = tryGit(['worktree', 'list', '--porcelain'], { cwd: c.cwd }) || '';
  for (const block of list.split('\n\n')) {
    const wt = /^worktree (.+)$/m.exec(block);
    if (wt && block.split('\n').includes(`branch refs/heads/${c.base}`)) return wt[1];
  }
  return null;
}

/** True when the checkout has no staged or unstaged edits to these files. */
function cleanFor(wt, files) {
  return ['diff', 'diff --cached'].every((d) => tryGit([...d.split(' '), '--quiet', 'HEAD', '--', ...files], { cwd: wt }) !== null);
}

/**
 * Move the local default branch from `from` to `to` (compare-and-swap) and fast-forward its
 * checkout, only when that checkout has no edits to the changed files. Returns false when skipped.
 */
function advanceLocal(c, from, to) {
  const wt = defaultCheckout(c);
  const files = (tryGit(['diff', '--name-only', from, to], { cwd: c.cwd }) || '').split('\n').filter(Boolean);
  if (wt && !cleanFor(wt, files)) return false;
  if (tryGit(['update-ref', `refs/heads/${c.base}`, to, from], { cwd: c.cwd }) === null) return null;
  if (wt && tryGit(['read-tree', '-m', '-u', from, to], { cwd: wt }) === null) {
    tryGit(['update-ref', `refs/heads/${c.base}`, from, to], { cwd: c.cwd }); // e.g. an untracked file in the way
    return false;
  }
  return true;
}

/**
 * Commit edits to shared files straight onto the default branch.
 * edits: { 'work-state.md': (oldText) => newText, ... }. An edit may throw to abort.
 * Returns { changed, commit, pushed }.
 */
function updateShared(c, edits, message, { retries = 4 } = {}) {
  for (let attempt = 0; attempt < retries; attempt++) {
    const state = fetchState(c);
    if (state === 'offline') throw new Error(`cannot reach ${c.remote}; shared state was not changed (retry when online)`);
    const remote = state === 'ok' || state === 'missing';
    const ref = state === 'ok' ? `refs/remotes/${c.remote}/${c.base}` : `refs/heads/${c.base}`;
    const tip = tryGit(['rev-parse', '--verify', '-q', ref], { cwd: c.cwd });
    if (!tip) throw new Error(`no ${c.base} branch to write shared state on`);
    const changed = {};
    for (const [file, edit] of Object.entries(edits)) {
      const before = showFile(c, tip, file);
      const after = edit(before);
      if (after !== before) changed[file] = after;
    }
    const files = Object.keys(changed);
    if (!files.length) return { changed: false, commit: tip, pushed: false };

    const index = path.join(os.tmpdir(), `lifecycle-index-${process.pid}-${Date.now()}`);
    const env = { GIT_INDEX_FILE: index };
    let commit;
    try {
      git(['read-tree', tip], { cwd: c.cwd, env });
      for (const [file, text] of Object.entries(changed)) {
        const blob = git(['hash-object', '-w', '--stdin'], { cwd: c.cwd, input: text });
        git(['update-index', '--add', '--cacheinfo', `100644,${blob},${file}`], { cwd: c.cwd, env });
      }
      const tree = git(['write-tree'], { cwd: c.cwd, env });
      commit = git(['commit-tree', tree, '-p', tip, '-m', `${message} [skip ci]`], { cwd: c.cwd });
    } finally {
      fs.rmSync(index, { force: true });
    }

    if (remote) {
      try {
        git(['push', '-q', c.remote, `${commit}:refs/heads/${c.base}`], { cwd: c.cwd, timeout: 60000 });
      } catch (e) {
        const err = String(e.stderr || e.message);
        if (/\[rejected\][^\n]*\((fetch first|non-fast-forward)\)|stale info/i.test(err)) continue; // lost the race
        const why = err.split('\n').filter((l) => /^remote:|\[remote rejected\]/.test(l)).join('; ') || err.trim().split('\n').pop();
        throw new Error(`push to ${c.remote}/${c.base} refused: ${why}`);
      }
      tryGit(['update-ref', `refs/remotes/${c.remote}/${c.base}`, commit], { cwd: c.cwd });
      const local = tryGit(['rev-parse', '--verify', '-q', `refs/heads/${c.base}`], { cwd: c.cwd });
      if (local && isAncestor(c, local, commit) && advanceLocal(c, local, commit) === false) {
        process.stderr.write(`note: local ${c.base} left behind: ${defaultCheckout(c)} has edits in the way; pull there when done\n`);
      }
      return { changed: true, commit, pushed: true };
    }
    const moved = advanceLocal(c, tip, commit);
    if (moved === false) throw new Error(`${defaultCheckout(c)} has uncommitted edits to ${files.join(', ')} (or files in the way); commit or discard them first`);
    if (moved === null) continue; // lost the race
    return { changed: true, commit, pushed: false };
  }
  throw new Error('another agent kept changing the shared state; try again');
}

module.exports = { git, tryGit, ctx, fetchBase, fetchState, baseRef, readShared, updateShared, isAncestor };
