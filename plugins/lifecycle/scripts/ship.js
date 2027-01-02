#!/usr/bin/env node
'use strict';
/**
 * ship — the handover: bring the default branch in, run the full tests, push, open (or reuse)
 * the PR, and put the item in "waiting on O" until she merges.
 *
 *   ship.js --slug <slug> --title "<PR title>" --body-file <file> [--scope full|affected] [--draft]
 *
 * Commit first (the agent writes the message). Refuses the default branch. The default branch
 * comes in as a merge (pushed history is never rewritten); a conflict stops it with the files
 * to resolve. Without gh or a GitHub remote it prints the compare URL instead.
 */
const fs = require('fs');
const { execFileSync, spawnSync } = require('child_process');
const { ctx, git, tryGit, fetchBase, baseRef, isAncestor } = require('../lib/git');
const github = require('../lib/github');

function arg(k) {
  const i = process.argv.indexOf(`--${k}`);
  return i < 0 ? null : process.argv[i + 1];
}

function die(msg) {
  process.stderr.write(`ship: ${msg}\n`);
  process.exit(1);
}

const c = ctx();
const slug = arg('slug');
const title = arg('title');
if (!slug || !title) die('usage: ship.js --slug <slug> --title "<title>" --body-file <file> [--draft]');
if (!c.branch || c.branch === 'HEAD' || c.branch === c.base) die(`on ${c.branch || 'no branch'}; ship works from a mission branch`);
if (tryGit(['status', '--porcelain', '--untracked-files=no'], { cwd: c.cwd })) die('uncommitted changes; commit them first');
if (!c.remote) die('no git remote; nothing to push');

fetchBase(c);
const base = baseRef(c);
if (!isAncestor(c, base, 'HEAD')) {
  try {
    git(['merge', '-q', '--no-edit', base], { cwd: c.cwd, timeout: 120000 });
    console.log(`merged ${c.base} into ${c.branch}`);
  } catch {
    const files = tryGit(['diff', '--name-only', '--diff-filter=U'], { cwd: c.cwd }) || '';
    tryGit(['merge', '--abort'], { cwd: c.cwd });
    die(`${c.branch} conflicts with ${c.base}${files ? ` in: ${files.split('\n').join(', ')}` : ''}. Merge ${base} yourself, resolve, commit, then ship again.`);
  }
}
const tests = spawnSync(process.execPath, [require.resolve('./test.js'), '--scope', arg('scope') || 'full'], { cwd: c.cwd, encoding: 'utf-8' });
process.stdout.write(tests.stdout || '');
if (tests.status !== 0) die(`tests red on ${c.branch} with ${c.base} merged in; fix them, commit, then ship again.${tests.stderr ? `\n${tests.stderr.trim()}` : ''}`);

try {
  git(['push', '-q', '-u', c.remote, `HEAD:refs/heads/${c.branch}`], { cwd: c.cwd, timeout: 120000 });
} catch (e) {
  die(`push failed: ${String(e.stderr || e.message).trim().split('\n').pop()}`);
}

const r = github.repoOf(c);
let url = null;
if (r) {
  const open = github.api(`repos/${r.owner}/${r.repo}/pulls?state=open&head=${r.owner}:${encodeURIComponent(c.branch)}`);
  if (open && open[0]) url = open[0].html_url;
  else {
    const bodyFile = arg('body-file');
    const body = bodyFile && fs.existsSync(bodyFile) ? fs.readFileSync(bodyFile, 'utf-8') : '';
    const fields = { title, head: c.branch, base: c.base, body };
    if (process.argv.includes('--draft')) fields.draft = true;
    const pr = github.api(`repos/${r.owner}/${r.repo}/pulls`, fields, 'POST');
    if (pr && pr.html_url) url = pr.html_url;
  }
}
if (!url) {
  const compare = r ? `https://github.com/${r.owner}/${r.repo}/compare/${c.base}...${encodeURIComponent(c.branch)}?expand=1` : `${c.remote} ${c.branch}`;
  console.log(`pushed ${c.branch}; open the PR yourself: ${compare}`);
  process.exit(0);
}
const ws = (...a) => execFileSync(process.execPath, [require.resolve('./ws.js'), ...a], { cwd: c.cwd, stdio: ['ignore', 'ignore', 'inherit'] });
try {
  ws('pr', slug, url);
  ws('wait', slug, `review and merge PR ${url}`);
} catch {
  process.stderr.write(`note: board not updated; run ws.js pr ${slug} ${url}\n`);
}
console.log(`PR ${url}`);
