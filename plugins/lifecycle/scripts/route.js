#!/usr/bin/env node
'use strict';
/**
 * route — print the size rule, or one track as a checklist, from tracks.json.
 *
 *   route.js            size rule + tracks
 *   route.js <track>    that track's steps (patch, task, feature, spike, session)
 */
const path = require('path');
const T = require('../tracks.json');

const root = path.resolve(__dirname, '..');
const cmd = (run) => {
  const [file, ...args] = run.split(' ');
  return `node "${path.join(root, file)}"${args.length ? ' ' + args.join(' ') : ''}`;
};

function track(id) {
  const t = T.tracks[id];
  if (!t) {
    console.error(`unknown track "${id}"; one of: ${Object.keys(T.tracks).join(', ')}`);
    process.exit(2);
  }
  const out = [`${t.title} (${t.size}): ${t.when}`];
  let n = 0;
  for (const ph of t.phases) {
    if (t.phases.length > 1) out.push(`${ph.label}:`);
    for (const s of ph.steps) {
      if (s.mode === 'off') continue;
      const parts = [s.who === 'advisor' ? `ask ${s.agent}` : s.mode === 'gate' ? 'owner' : s.mode];
      if (s.skill) parts.push(`skill ${s.skill}`);
      if (s.test) parts.push(`tests ${s.test}`);
      if (s.loop) parts.push(`≤${s.loop.max} rounds`);
      if (s.when) parts.push(`only if ${s.when}`);
      const fallback = s.mode === 'sub' && s.agent ? `  (exit 3 → ask ${s.agent})` : '';
      const run = s.run && s.run.startsWith('scripts/') && s.mode !== 'main' ? `\n   $ ${cmd(s.run)}${fallback}` : '';
      out.push(`${++n}. ${s.title} [${parts.join(', ')}] ${s.why}${run}`);
    }
  }
  console.log(out.join('\n'));
}

const id = process.argv[2];
if (id) track(id);
else {
  console.log(['Size rule:', ...T.sizeRule.map((l) => `- ${l}`), '', 'Tracks: ' + Object.entries(T.tracks).map(([k, t]) => `${k} (${t.size})`).join(' · '), `Next: node "${__filename}" <track>`].join('\n'));
}
