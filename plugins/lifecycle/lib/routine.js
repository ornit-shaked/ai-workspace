'use strict';
/**
 * The routine for sessions that run no plugin hooks (cloud, Duet threads, CI): a launcher in the
 * project and a block in its CLAUDE.md or AGENTS.md. Both land on the default branch through
 * `ws.js migrate`, like every shared file, so no checkout is left dirty.
 */
const fs = require('fs');
const path = require('path');

const LAUNCHER = '.ai-workspace/lc.js';
const launcherText = () => fs.readFileSync(path.join(__dirname, '..', 'skills', 'setup', 'templates', 'project', LAUNCHER), 'utf-8');

const BLOCK = [
  '<!-- lifecycle:routine-begin -->',
  '## Work board (lifecycle)',
  '- No lifecycle digest in your context yet? Run `node .ai-workspace/lc.js prime` first and follow it.',
  '- Drop anything for later, bugs found mid-task included (never fixed in the current task): `node .ai-workspace/lc.js ws inbox "<text>"`.',
  '<!-- lifecycle:routine-end -->',
];
const RE = /<!-- lifecycle:routine-begin -->[\s\S]*?<!-- lifecycle:routine-end -->/;

/** The agent file to carry the block: CLAUDE.md, else AGENTS.md, else a new CLAUDE.md. `has(file)` says whether it exists. */
const target = (has) => ['CLAUDE.md', 'AGENTS.md'].find(has) || 'CLAUDE.md';

/** The text with the block added or refreshed (same text when already current). */
function withBlock(text) {
  const t = text || '';
  const eol = t.includes('\r\n') ? '\r\n' : '\n';
  const block = BLOCK.join(eol);
  if (RE.test(t)) return t.replace(RE, block);
  return `${t}${t && !t.endsWith(eol) ? eol : ''}${t ? eol : ''}${block}${eol}`;
}

module.exports = { LAUNCHER, launcherText, target, withBlock };
