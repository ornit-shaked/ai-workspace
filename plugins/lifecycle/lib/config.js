'use strict';
/** Project settings: `.ai-workspace/lifecycle.json` (optional). Every key has a default. */
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  files: {
    board: 'work-state.md',
    history: '.project-brain/memory/history.md',
    decisions: '.project-brain/memory/decisions.md',
    lessons: '.project-brain/inbox/lessons.md',
    goal: '.project-brain/goal.md',
    adr: 'docs/adr',
  },
  staleDays: 7,
  tests: null,
  advisors: {},
  review: { runner: 'auto' },
};

function load(root) {
  let user = {};
  try {
    user = JSON.parse(fs.readFileSync(path.join(root, '.ai-workspace', 'lifecycle.json'), 'utf-8'));
  } catch (e) {
    if (e.code !== 'ENOENT') process.stderr.write(`note: .ai-workspace/lifecycle.json ignored (${e.message})\n`);
  }
  return { ...DEFAULTS, ...user, files: { ...DEFAULTS.files, ...(user.files || {}) } };
}

module.exports = { load, DEFAULTS };
