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
    notes: '.project-brain/items',
    archive: '.project-brain/archive/work-state-legacy.md',
  },
  leaseHours: 24,
  nudgeMinutes: 60,
  tests: null,
  advisors: {},
  review: { runner: 'auto' },
  ship: { checks: 'auto', waitMinutes: 8 },
};

function load(root) {
  let user = {};
  try {
    user = JSON.parse(fs.readFileSync(path.join(root, '.ai-workspace', 'lifecycle.json'), 'utf-8'));
  } catch (e) {
    if (e.code !== 'ENOENT') process.stderr.write(`note: .ai-workspace/lifecycle.json ignored (${e.message})\n`);
  }
  const cfg = { ...DEFAULTS, ...user, files: { ...DEFAULTS.files, ...(user.files || {}) }, ship: { ...DEFAULTS.ship, ...(user.ship || {}) } };
  if (user.staleDays && !user.leaseHours) cfg.leaseHours = user.staleDays * 24; // pre-4.2 key
  return cfg;
}

module.exports = { load, DEFAULTS };
