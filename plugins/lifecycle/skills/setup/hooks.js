/**
 * Lifecycle plugin-specific setup hooks.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// sha256 of the 3.x `.features/AGENTS.md` template, which tells agents to edit work-state gates in
// a branch and to use superpowers paths. Replaced by the 4.x pointer only when left unedited.
const FEATURES_AGENTS_V3 = '632252c00a77a88eee4d97970a43c7c320f7a736769656064eccc3cb7d3eb6c9';

module.exports = {
  postInstall: ({ projectRoot }) => {
    const target = path.join(projectRoot, '.features', 'AGENTS.md');
    if (!fs.existsSync(target)) return;
    const text = fs.readFileSync(target, 'utf-8').replace(/\r\n/g, '\n');
    if (crypto.createHash('sha256').update(text).digest('hex') !== FEATURES_AGENTS_V3) return;
    fs.copyFileSync(path.join(__dirname, 'templates', 'project', 'features-agents.md'), target);
  },
};
