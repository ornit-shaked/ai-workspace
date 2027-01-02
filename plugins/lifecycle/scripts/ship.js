#!/usr/bin/env node
'use strict';
/**
 * ship — the handover: bring the default branch in, run the full tests, push, open (or reuse)
 * the PR, and put the item in "waiting on O" once the checks are green.
 *
 *   ship.js --slug <slug> --title "<PR title>" --body-file <file> [--scope full|affected] [--draft]
 *
 * Commit first (the agent writes the message). Refuses the default branch. The default branch
 * comes in as a merge (pushed history is never rewritten); a conflict stops it with the files
 * to resolve. Checks: with GitHub CI (`.github/workflows`) the PR's CI runs them and ship waits
 * for the verdict (`ship.checks`: auto | ci | local); otherwise the tests run here first.
 * Without gh or a GitHub remote it prints the compare URL instead.
 */
const fs = require('fs');
const path = require('path');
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
const waitOnly = process.argv.includes('--wait');
if (!slug || (!title && !waitOnly)) die('usage: ship.js --slug <slug> --title "<title>" --body-file <file> [--scope full|affected] [--draft] | ship.js --slug <slug> --wait');
if (!c.branch || c.branch === 'HEAD' || c.branch === c.base) die(`on ${c.branch || 'no branch'}; ship works from a mission branch`);
if (!c.remote) die('no git remote; nothing to push');
const cfg = require('../lib/config').load(c.cwd);
const r = github.repoOf(c);
const hasCi = () => { try { return fs.readdirSync(path.join(c.cwd, '.github', 'workflows')).some((f) => /\.ya?ml$/.test(f)); } catch { return false; } };
const mode = cfg.ship.checks === 'auto' ? (r && hasCi() ? 'ci' : 'local') : cfg.ship.checks;
const ws = (...a) => execFileSync(process.execPath, [require.resolve('./ws.js'), ...a], { cwd: c.cwd, stdio: ['ignore', 'ignore', 'inherit'] });
const board = (...a) => { try { ws(...a); } catch { process.stderr.write(`note: board not updated (ws.js ${a.join(' ')})\n`); } };
const localTests = () => {
  const t = spawnSync(process.execPath, [require.resolve('./test.js'), '--scope', arg('scope') || 'full'], { cwd: c.cwd, encoding: 'utf-8' });
  process.stdout.write(t.stdout || '');
  if (t.status !== 0) die(`tests red on ${c.branch} with ${c.base} merged in; fix them, commit, then ship again.${t.stderr ? `\n${t.stderr.trim()}` : ''}`);
};

/** Wait for the repo's GitHub Actions runs on the pushed commit (no LLM tokens while it waits). Exit 0 green, 1 red, 4 still running. */
function awaitChecks(url, sha) {
  const end = Date.now() + cfg.ship.waitMinutes * 6e4;
  const appear = Date.now() + 3 * 6e4;
  for (;;) {
    const runs = github.workflowRuns(c, sha);
    const v = github.verdict(runs);
    if (v === 'green') {
      board('wait', slug, `review and merge PR ${url}`);
      return console.log(`CI green. PR ${url} waits for O's review and merge.`);
    }
    if (v === 'red') {
      const failed = runs.filter((x) => !['success', 'neutral', 'skipped'].includes(x.conclusion));
      board('next', slug, `CI red on ${url}: ${failed.map((x) => x.name).join(', ')}; fix, commit, ship again`);
      process.stderr.write(`ship: CI red on ${url}\n${failed.map((x) => `  ${x.name}: ${x.conclusion} ${x.url || ''}`).join('\n')}\n`);
      process.exit(1);
    }
    if (v === 'none' && Date.now() > appear) {
      console.log('no CI ran on this commit; running the tests here');
      localTests();
      board('wait', slug, `review and merge PR ${url}`);
      return console.log(`PR ${url} waits for O's review and merge.`);
    }
    if (Date.now() > end) {
      board('next', slug, `CI running on ${url}; ship.js --slug ${slug} --wait`);
      console.log(`CI still running on ${url}. Check again later: ship.js --slug ${slug} --wait`);
      process.exit(4);
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15000); // sleep without a shell (Windows too)
  }
}

if (waitOnly) {
  const open = r && github.api(`repos/${r.owner}/${r.repo}/pulls?state=open&head=${r.owner}:${encodeURIComponent(c.branch)}`);
  if (!open || !open[0]) die(`no open PR for ${c.branch}`);
  awaitChecks(open[0].html_url, open[0].head.sha);
  process.exit(0);
}
if (tryGit(['status', '--porcelain', '--untracked-files=no'], { cwd: c.cwd })) die('uncommitted changes; commit them first');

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
if (mode === 'local') localTests();

try {
  git(['push', '-q', '-u', c.remote, `HEAD:refs/heads/${c.branch}`], { cwd: c.cwd, timeout: 120000 });
} catch (e) {
  die(`push failed: ${String(e.stderr || e.message).trim().split('\n').pop()}`);
}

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
board('pr', slug, url);
if (mode === 'ci') awaitChecks(url, git(['rev-parse', 'HEAD'], { cwd: c.cwd }));
else {
  board('wait', slug, `review and merge PR ${url}`);
  console.log(`PR ${url}`);
}
