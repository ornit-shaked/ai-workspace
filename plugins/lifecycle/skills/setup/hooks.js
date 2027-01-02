/**
 * Lifecycle plugin-specific setup hooks.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// sha256 of the 3.x `.features/AGENTS.md` template, which tells agents to edit work-state gates in
// a branch and to use superpowers paths. Replaced by the 4.x pointer only when left unedited.
const FEATURES_AGENTS_V3 = '632252c00a77a88eee4d97970a43c7c320f7a736769656064eccc3cb7d3eb6c9';

// The routine, where every agent reads it (cloud sessions and Duet threads don't run plugin hooks).
const BLOCK = [
  '<!-- lifecycle:routine-begin -->',
  '## Work board (lifecycle)',
  '- No lifecycle digest in your context yet? Run `node .ai-workspace/lc.js prime` first and follow it.',
  '- Drop anything for later, bugs found mid-task included (never fixed in the current task): `node .ai-workspace/lc.js ws inbox "<text>"`.',
  '<!-- lifecycle:routine-end -->',
].join('\n');

/** Add or refresh the routine block in CLAUDE.md, else AGENTS.md, else a new CLAUDE.md. */
function routineBlock(projectRoot) {
  const target = ['CLAUDE.md', 'AGENTS.md'].map((f) => path.join(projectRoot, f)).find((f) => fs.existsSync(f)) || path.join(projectRoot, 'CLAUDE.md');
  const text = fs.existsSync(target) ? fs.readFileSync(target, 'utf-8') : '';
  const re = /<!-- lifecycle:routine-begin -->[\s\S]*?<!-- lifecycle:routine-end -->/;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const block = BLOCK.split('\n').join(eol);
  const next = re.test(text) ? text.replace(re, block) : `${text}${text && !text.endsWith(eol) ? eol : ''}${text ? eol : ''}${block}${eol}`;
  if (next !== text) fs.writeFileSync(target, next);
}

module.exports = {
  routineBlock,
  postInstall: ({ projectRoot }) => {
    routineBlock(projectRoot);
    const target = path.join(projectRoot, '.features', 'AGENTS.md');
    if (!fs.existsSync(target)) return;
    const text = fs.readFileSync(target, 'utf-8').replace(/\r\n/g, '\n');
    if (crypto.createHash('sha256').update(text).digest('hex') !== FEATURES_AGENTS_V3) return;
    fs.copyFileSync(path.join(__dirname, 'templates', 'project', 'features-agents.md'), target);
  },
};
