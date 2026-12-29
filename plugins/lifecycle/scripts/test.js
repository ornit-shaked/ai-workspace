#!/usr/bin/env node
'use strict';
/**
 * test — run the project's tests at the scope a step allows, print one line on green.
 *
 *   test.js --scope affected|full|<named> [--files a,b] [--dry]
 *
 * Scopes come from `tests` in .ai-workspace/lifecycle.json, else from the project type
 * (package.json, pubspec.yaml, pyproject/pytest). `affected` maps changed files (vs the
 * default branch, plus uncommitted and untracked) to test files; `{tests}` in the command
 * receives them. Full output goes to <git-common-dir>/lifecycle/test-runs/; on red only
 * the failing lines and the log path are printed.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { ctx, tryGit, baseRef } = require('../lib/git');
const config = require('../lib/config');

const DOCS = /\.(md|mdx|txt|rst)$|^docs\/|(^|\/)LICENSE/i;

function detect(root) {
  const has = (f) => fs.existsSync(path.join(root, f));
  if (has('pubspec.yaml')) {
    return {
      affected: 'flutter test {tests}',
      full: 'flutter test',
      map: [['^lib/(.*)\\.dart$', 'test/$1_test.dart'], ['^test/.*_test\\.dart$', '$0']],
    };
  }
  if (has('package.json')) {
    return {
      affected: 'node --test {tests}',
      full: 'npm test',
      map: [['^(?:src|lib)/(.*)\\.(c?js|mjs|ts)$', 'test/$1.test.$2'], ['^(.*)\\.(c?js|mjs|ts)$', '$1.test.$2'], ['^.*\\.test\\.(c?js|mjs|ts)$', '$0']],
    };
  }
  if (has('pyproject.toml') || has('pytest.ini') || has('setup.cfg')) {
    return {
      affected: 'pytest -q {tests}',
      full: 'pytest -q',
      map: [['^(?:src/)?(?:.*/)?([^/]+)\\.py$', 'tests/test_$1.py'], ['^(?:.*/)?test_[^/]+\\.py$', '$0']],
    };
  }
  return null;
}

function changedFiles(c) {
  const mb = tryGit(['merge-base', 'HEAD', baseRef(c)], { cwd: c.cwd });
  const lines = [
    mb && tryGit(['diff', '--name-only', mb], { cwd: c.cwd }),
    tryGit(['ls-files', '--others', '--exclude-standard'], { cwd: c.cwd }),
  ].filter(Boolean).join('\n');
  return [...new Set(lines.split('\n').filter(Boolean))];
}

function mapTests(root, files, map) {
  const out = new Set();
  for (const f of files) {
    for (const [re, to] of map || []) {
      const m = new RegExp(re).exec(f);
      if (!m) continue;
      const t = to.replace(/\$(\d)/g, (_, n) => m[Number(n)] || '');
      if (fs.existsSync(path.join(root, t))) out.add(t);
    }
  }
  return [...out];
}

function failLines(log) {
  const lines = log.split('\n');
  const hits = lines.filter((l) => /\b(fail(ed|ure)?|error|✗|✖|not ok|expected|assert)/i.test(l) && !/\b0 fail/i.test(l));
  const pick = (hits.length ? hits : lines.slice(-30)).slice(0, 30);
  return pick.map((l) => (l.length > 200 ? l.slice(0, 197) + '...' : l)).join('\n');
}

function main() {
  const argv = process.argv.slice(2);
  const get = (k) => {
    const i = argv.indexOf(`--${k}`);
    return i < 0 ? null : argv[i + 1];
  };
  const scope = get('scope') || 'affected';
  const c = ctx();
  const profile = config.load(c.cwd).tests || detect(c.cwd);
  if (!profile) return console.log('SKIP no test profile (add "tests" to .ai-workspace/lifecycle.json)');

  const changed = get('files') ? get('files').split(',') : changedFiles(c);
  if (changed.length && changed.every((f) => DOCS.test(f))) return console.log(`SKIP ${scope}: docs-only change`);

  let cmd = profile[scope];
  if (!cmd) return console.error(`FAIL unknown scope "${scope}" (have: ${Object.keys(profile).filter((k) => k !== 'map').join(', ')})`), process.exit(2);
  if (cmd.includes('{tests}')) {
    const tests = mapTests(c.cwd, changed, profile.map);
    if (tests.length) cmd = cmd.replace('{tests}', tests.map((t) => JSON.stringify(t)).join(' '));
    else if (!changed.length) return console.log(`SKIP ${scope}: nothing changed`);
    else if (profile.full && !profile.full.includes('{tests}')) {
      process.stderr.write(`no tests map to the ${changed.length} changed file(s) → running full\n`);
      cmd = profile.full;
    } else return console.log(`SKIP ${scope}: no tests map to the changed files and no full scope`);
  }
  if (argv.includes('--dry')) return console.log(cmd);

  const dir = path.resolve(c.cwd, tryGit(['rev-parse', '--git-common-dir'], { cwd: c.cwd }), 'lifecycle', 'test-runs');
  fs.mkdirSync(dir, { recursive: true });
  const logFile = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}-${scope}.log`);
  const t0 = Date.now();
  const r = spawnSync(cmd, { cwd: c.cwd, shell: true, encoding: 'utf-8', maxBuffer: 256 * 1024 * 1024 });
  const log = `$ ${cmd}\n${r.stdout || ''}${r.stderr || ''}`;
  fs.writeFileSync(logFile, log);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (r.status === 0) return console.log(`PASS ${scope} ${secs}s`);
  console.log(`FAIL ${scope} ${secs}s (exit ${r.status}) log: ${logFile}\n${failLines(log)}`);
  process.exit(1);
}

main();
