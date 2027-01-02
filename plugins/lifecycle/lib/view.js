'use strict';
/**
 * The board as agents read it: grouped, with what blocks each ready item and which claims
 * went silent. Local refs only (no network), so prime and hooks stay fast.
 */
const board = require('./board');
const { tryGit } = require('./git');

/** Last activity on an item: newest of its `seen:`/`since:` stamp and its branch's last commit (ms). */
function lastActive(c, item) {
  const f = item.fields;
  const stamp = Date.parse(f.seen || f.since || '') || 0;
  if (!f.branch) return stamp;
  const refs = [`refs/remotes/${c.remote}/${f.branch}`, `refs/heads/${f.branch}`];
  const tips = refs.map((r) => Number(tryGit(['log', '-1', '--format=%ct', r, '--'], { cwd: c.cwd })) * 1000 || 0);
  return Math.max(stamp, ...tips);
}

/** An in-progress claim with no board write and no commit for leaseHours. An open PR is never silent: it waits for O. */
const isStale = (c, cfg, item) => board.MARK.active === item.mark && !item.fields.pr && Date.now() - lastActive(c, item) > cfg.leaseHours * 36e5;

/** { inProgress, waiting, startable, blocked, inbox } arrays of items, in board order. */
function classify(c, cfg, b) {
  const g = { inProgress: [], waiting: [], startable: [], blocked: [], inbox: [] };
  for (const i of b.items.filter(Boolean)) {
    if (i.mark === board.MARK.active) g.inProgress.push(i);
    else if (i.mark === board.MARK.waiting) g.waiting.push(i);
    else if (i.mark === board.MARK.inbox) g.inbox.push(i);
    else if (board.blocker(b, i)) g.blocked.push(i);
    else g.startable.push(i);
  }
  return g;
}

/** Text lines for the digest and `ws.js list`; at most `max` per group. */
function lines(c, cfg, b, { max = 12 } = {}) {
  const g = classify(c, cfg, b);
  const held = (i) => (i.fields.branch ? ` [${i.fields.branch}${i.fields.by ? ', ' + i.fields.by : ''}${isStale(c, cfg, i) ? ', silent, free to take' : ''}]` : '');
  const fmt = {
    inProgress: (i) => `${i.slug} (${i.track})${held(i)} — ${i.fields.next || i.title}${i.fields.pr ? ' ' + i.fields.pr : ''}`,
    waiting: (i) => `${i.slug} (${i.track})${held(i)} — ${i.fields.next || i.title}`,
    startable: (i) => `${i.slug} (${i.track}) — ${i.title}`,
    blocked: (i) => `${i.slug} (${i.track}) — ${board.blocker(b, i)}`,
    inbox: (i) => `${i.slug} — ${i.title}`,
  };
  const labels = { inProgress: 'In progress', waiting: 'Waiting on O', startable: 'You can start (first = next)', blocked: 'Blocked', inbox: 'Inbox (triage first: skill triage)' };
  const out = [];
  for (const k of Object.keys(labels)) {
    if (!g[k].length) continue;
    out.push(`${labels[k]}:`, ...g[k].slice(0, max).map((i) => `  ${fmt[k](i)}`));
    if (g[k].length > max) out.push(`  … ${g[k].length - max} more (ws.js)`);
  }
  return { lines: out, groups: g };
}

module.exports = { lastActive, isStale, classify, lines };
