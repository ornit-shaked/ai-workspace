'use strict';
/**
 * Git helpers for shared state. Shared files are changed with plumbing, straight on the
 * default branch: build a commit on top of the branch tip, then move the branch with a
 * compare-and-swap (`update-ref <new> <old>`) or a non-forced push. A lost race retries
 * from the new tip, so two agents can never overwrite each other's board change.
 * Nothing here checks out a branch or touches a working tree, except to fast-forward a
 * checkout of the default branch whose copy of the file is clean.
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
    env: opts.env ? { ...process.env, ...opts.env } : process.env,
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

/** Fetch the default branch; returns false when offline (callers continue on local refs). */
function fetchBase(c) {
  if (!c.remote) return false;
  return tryGit(['fetch', '-q', c.remote, `+refs/heads/${c.base}:refs/remotes/${c.remote}/${c.base}`], { cwd: c.cwd, timeout: 30000 }) !== null;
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

/** Fast-forward a checkout of the default branch from `from` to `to` if it is clean enough. */
function syncCheckout(c, from, to) {
  const list = tryGit(['worktree', 'list', '--porcelain'], { cwd: c.cwd }) || '';
  for (const block of list.split('\n\n')) {
    const wt = /^worktree (.+)$/m.exec(block);
    if (!wt || !new RegExp(`^branch refs/heads/${c.base}$`, 'm').test(block)) continue;
    if (tryGit(['read-tree', '-m', '-u', from, to], { cwd: wt[1] }) === null) {
      process.stderr.write(`note: ${wt[1]} has local edits to a shared file; run git status there\n`);
    }
  }
}

/**
 * Commit edits to shared files straight onto the default branch.
 * edits: { 'work-state.md': (oldText) => newText, ... }. An edit may throw to abort.
 * Returns { changed, commit, pushed }.
 */
function updateShared(c, edits, message, { retries = 4 } = {}) {
  for (let attempt = 0; attempt < retries; attempt++) {
    const online = fetchBase(c);
    const ref = baseRef(c);
    const tip = git(['rev-parse', ref], { cwd: c.cwd });
    const changed = {};
    for (const [file, edit] of Object.entries(edits)) {
      const before = showFile(c, tip, file);
      const after = edit(before);
      if (after !== before) changed[file] = after;
    }
    if (!Object.keys(changed).length) return { changed: false, commit: tip, pushed: false };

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

    const localRef = `refs/heads/${c.base}`;
    const local = tryGit(['rev-parse', '--verify', '-q', localRef], { cwd: c.cwd });
    if (c.remote && ref.startsWith('refs/remotes/') && online) {
      try {
        git(['push', '-q', c.remote, `${commit}:refs/heads/${c.base}`], { cwd: c.cwd, timeout: 60000 });
      } catch (e) {
        const err = String(e.stderr || e.message);
        if (/rejected|non-fast-forward|fetch first|stale info/i.test(err)) continue; // lost the race
        throw new Error(`push to ${c.remote}/${c.base} failed: ${err.trim().split('\n').pop()}`);
      }
      tryGit(['update-ref', `refs/remotes/${c.remote}/${c.base}`, commit], { cwd: c.cwd });
      if (local && isAncestor(c, local, commit) && tryGit(['update-ref', localRef, commit, local], { cwd: c.cwd }) !== null) {
        syncCheckout(c, local, commit);
      }
      return { changed: true, commit, pushed: true };
    }
    if (c.remote && !online) throw new Error(`cannot reach ${c.remote}; shared state was not changed (retry when online)`);
    if (tryGit(['update-ref', localRef, commit, tip], { cwd: c.cwd }) === null) continue; // lost the race
    syncCheckout(c, tip, commit);
    return { changed: true, commit, pushed: false };
  }
  throw new Error('another agent kept changing the shared state; try again');
}

module.exports = { git, tryGit, ctx, fetchBase, baseRef, readShared, updateShared, isAncestor };
