#!/usr/bin/env node
'use strict';
/**
 * flow — draw docs/flow.html (self-contained, offline) from tracks.json.
 *   flow.js [--out <file>]   write it        flow.js --check   exit 1 when docs/flow.html is stale
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const tracks = fs.readFileSync(path.join(root, 'tracks.json'), 'utf-8');
const version = require(path.join(root, '.claude-plugin', 'plugin.json')).version;
const embed = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
const meta = { source: `lifecycle ${version}`, from: 'plugins/lifecycle/tracks.json', generated: `v${version}` };
const html = '<!doctype html>\n<meta charset="utf-8">\n' + fs.readFileSync(path.join(__dirname, 'flow.template.html'), 'utf-8')
  .replace('__HASH__', version)
  .replace('__GRAPH_JSON__', () => embed(JSON.parse(tracks)))
  .replace('__META_JSON__', () => embed(meta));

const i = process.argv.indexOf('--out');
const out = i > -1 ? process.argv[i + 1] : path.join(root, 'docs', 'flow.html');
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(out) ? fs.readFileSync(out, 'utf-8') : '';
  if (cur !== html) {
    console.error(`${path.relative(process.cwd(), out)} is stale: run npm run flow`);
    process.exit(1);
  }
  console.log('flow.html up to date');
} else {
  fs.writeFileSync(out, html);
  console.log(`wrote ${out}`);
}
