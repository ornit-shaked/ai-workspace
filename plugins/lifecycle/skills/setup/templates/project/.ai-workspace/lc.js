#!/usr/bin/env node
'use strict';
// lifecycle launcher, for sessions without the plugin's hooks (cloud, Duet threads, CI).
//   node .ai-workspace/lc.js <ws|prime|route|ship|test|review> [args]
// Uses the installed lifecycle plugin; else a cached clone of its marketplace (refreshed daily).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const REPO = 'https://github.com/ornit-shaked/ai-workspace';
const home = os.homedir();
const newest = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).reverse().map((v) => path.join(dir, v)) : []);
const roots = [
  process.env.LIFECYCLE_HOME,
  ...newest(path.join(home, '.claude', 'plugins', 'cache', 'ornit-workspace', 'lifecycle')),
  path.join(home, '.claude', 'plugins', 'marketplaces', 'ornit-workspace', 'plugins', 'lifecycle'),
].filter(Boolean);
let root = roots.find((r) => fs.existsSync(path.join(r, 'scripts', 'ws.js')));
if (!root) {
  const cache = path.join(home, '.cache', 'ai-workspace');
  const git = (...a) => execFileSync('git', a, { stdio: ['ignore', 'ignore', 'inherit'], timeout: 120000 });
  try {
    if (!fs.existsSync(cache)) git('clone', '-q', '--depth', '1', REPO, cache);
    else {
      const stampFile = ['FETCH_HEAD', 'HEAD'].map((n) => path.join(cache, '.git', n)).find((f) => fs.existsSync(f)); // a fresh clone has no FETCH_HEAD
      if (!stampFile || Date.now() - fs.statSync(stampFile).mtimeMs > 864e5) git('-C', cache, 'pull', '-q', '--ff-only');
    }
  } catch (e) {
    if (!fs.existsSync(cache)) throw e;
  }
  root = path.join(cache, 'plugins', 'lifecycle');
}
const [cmd = 'ws', ...args] = process.argv.slice(2);
const file = cmd === 'prime' ? path.join('skills', 'prime', 'run.js') : path.join('scripts', `${cmd}.js`);
if (cmd === 'prime') args.unshift('--text');
try {
  execFileSync(process.execPath, [path.join(root, file), ...args], { stdio: 'inherit' });
} catch (e) {
  process.exit(e.status || 1);
}
