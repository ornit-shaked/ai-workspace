#!/usr/bin/env node
'use strict';
/**
 * review — run the shared review (skill `review`) on any agent CLI, so the reviewer need not
 * be the agent, or the model, that wrote the work.
 *
 *   review.js [--base <ref>] [--lens design,footprint] [--print]
 *
 * Builds one prompt from skills/review/SKILL.md, engineering/standard.md and checklists.md and
 * pipes it to `review.runner` in .ai-workspace/lifecycle.json:
 *   "auto"   (default) `codex exec -` when codex is on PATH and this is not a Codex session, else exit 3
 *   "agent"  always exit 3
 *   other    a shell command that reads the prompt on stdin (`claude -p`, `codex exec -`, ...)
 * Exit 0 = the runner's stdout is the review. 3 = no runner, or it failed: ask the `reviewer` agent
 * instead (same skill). 2 = usage or no base. --print only prints.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { ctx, tryGit } = require('../lib/git');
const { agentName } = require('../lib/agent');
const config = require('../lib/config');

const root = path.resolve(__dirname, '..');
const arg = (k) => {
  const i = process.argv.indexOf(`--${k}`);
  return i < 0 ? null : process.argv[i + 1];
};
const body = (f) => fs.readFileSync(path.join(root, 'skills', f), 'utf-8').replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, '').trim();
const noRunner = (why) => {
  console.error(`review: ${why}; ask the reviewer agent instead (same skill)`);
  process.exit(3);
};

let c;
try {
  c = ctx();
} catch (e) {
  console.error(`review: ${e.message}`);
  process.exit(2);
}
const remoteBase = c.remote && `${c.remote}/${c.base}`;
const base = arg('base') || (remoteBase && tryGit(['rev-parse', '--verify', '-q', remoteBase], { cwd: c.cwd }) ? remoteBase : c.base);
if (!tryGit(['rev-parse', '--verify', '-q', base], { cwd: c.cwd })) {
  console.error(`review: base ${base} not found; pass --base <ref>`);
  process.exit(2);
}
const lens = arg('lens');

const prompt = [
  `Review branch ${c.branch} against base ${base} in ${c.cwd}. Read-only.${lens ? ` Apply only these lenses: ${lens}.` : ''}`,
  'The files the review names (`engineering/standard.md`, `checklists.md`) follow it.',
  body('review/SKILL.md'),
  body('engineering/standard.md'),
  `# checklists.md\n\n${body('review/checklists.md')}`,
].join('\n\n') + '\n';

if (process.argv.includes('--print')) {
  process.stdout.write(prompt);
  process.exit(0);
}

const runner = (config.load(c.cwd).review || {}).runner || 'auto';
if (runner === 'agent') noRunner('review.runner is "agent"');
const onPath = (cmd) => spawnSync(`${cmd} --version`, { shell: true, stdio: 'ignore' }).status === 0;
if (runner === 'auto' && agentName() === 'codex') noRunner('this is a Codex session; a fresh agent reviews');
const cmd = runner === 'auto' ? (onPath('codex') ? 'codex exec -' : null) : runner;
if (!cmd) noRunner('codex is not installed');

const r = spawnSync(cmd, { shell: true, cwd: c.cwd, input: prompt, stdio: ['pipe', 'inherit', 'inherit'] });
if (r.error || r.status !== 0) noRunner(`runner "${cmd}" failed (exit ${r.status})`);
