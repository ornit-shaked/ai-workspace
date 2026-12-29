#!/usr/bin/env node
'use strict';
/**
 * ship — push the current branch, open (or reuse) its PR, record it on the board.
 *
 *   ship.js --slug <slug> --title "<PR title>" --body-file <file> [--draft]
 *
 * Commit first (the agent writes the message). Refuses the default branch. Without gh or a
 * GitHub remote it prints the compare URL instead. The agent writes the title and body;
 * this script does only the mechanical part.
 */
const fs = require('fs');
const { execFileSync } = require('child_process');
const { ctx, git, tryGit } = require('../lib/git');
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
try {
  execFileSync(process.execPath, [require.resolve('./ws.js'), 'pr', slug, url], { cwd: c.cwd, stdio: ['ignore', 'ignore', 'inherit'] });
} catch {
  process.stderr.write(`note: PR not recorded on the board; run ws.js pr ${slug} ${url}\n`);
}
console.log(`PR ${url}`);
