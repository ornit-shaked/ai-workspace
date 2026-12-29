#!/usr/bin/env node
'use strict';
/**
 * export — make lifecycle usable from agents that don't install Claude/Devin plugins.
 * Writes user-level files only (never into a project):
 *
 *   codex   ~/.agents/skills/<skill>/   ~/.codex/agents/<advisor>.toml   rules block in ~/.codex/AGENTS.md
 *   cursor  ~/.agents/skills/<skill>/   ~/.cursor/agents/<advisor>.md    prints the rules to paste into User Rules
 *
 *   export.js codex|cursor|all [--home <dir>] [--dry]
 *
 * Skills keep their names; script paths point at this checkout, so `git pull` here updates
 * scripts at once (re-run export after skills or advisors change). Files this script wrote
 * carry a marker; anything else with the same name is left alone.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..');
const VAR = '${CLAUDE_PLUGIN_ROOT:-$DEVIN_PLUGIN_ROOT}';
const MARK = '.lifecycle-export';
const SKIP_SKILLS = new Set(['setup']); // needs the plugin layout; run skills/setup/script.js instead

const argv = process.argv.slice(2);
const target = argv[0];
const hi = argv.indexOf('--home');
const home = hi > -1 ? path.resolve(argv[hi + 1]) : os.homedir();
const dry = argv.includes('--dry');
if (!['codex', 'cursor', 'all'].includes(target)) {
  console.error('usage: export.js codex|cursor|all [--home <dir>] [--dry]');
  process.exit(2);
}
const fill = (text) => text.split(VAR).join(root);
const log = [];

function write(file, text) {
  log.push(file);
  if (dry) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

function frontmatter(md) {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(md.replace(/\r\n/g, '\n'));
  const meta = {};
  for (const line of (m ? m[1] : '').split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: (m ? m[2] : md).trim() };
}

const AGENT_MARK = 'written by lifecycle export.js';
/** Write an agent file unless a file we did not write is already there. */
function writeAgent(file, text) {
  if (fs.existsSync(file) && !fs.readFileSync(file, 'utf-8').includes(AGENT_MARK)) {
    console.error(`skip ${file}: exists and was not written by lifecycle`);
    return;
  }
  write(file, text);
}

function ownedOrFree(dir) {
  return !fs.existsSync(dir) || fs.existsSync(path.join(dir, MARK));
}

function copyDir(src, dst) {
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d);
    else if (/\.(md|json|txt)$/.test(e.name)) write(d, fill(fs.readFileSync(s, 'utf-8')));
  }
}

function exportSkills() {
  const dest = path.join(home, '.agents', 'skills');
  for (const name of fs.readdirSync(path.join(root, 'skills'))) {
    if (SKIP_SKILLS.has(name)) continue;
    const dst = path.join(dest, name);
    if (!ownedOrFree(dst)) {
      console.error(`skip skill ${name}: ${dst} exists and was not written by lifecycle`);
      continue;
    }
    copyDir(path.join(root, 'skills', name), dst);
    write(path.join(dst, MARK), `lifecycle ${root}\n`);
  }
}

function advisors() {
  return fs.readdirSync(path.join(root, 'agents')).filter((f) => f.endsWith('.md')).map((f) => {
    const { meta, body } = frontmatter(fs.readFileSync(path.join(root, 'agents', f), 'utf-8'));
    return { name: meta.name || f.replace(/\.md$/, ''), description: meta.description || '', readonly: meta.readonly === 'true', body: fill(body) };
  });
}

function rulesBlock() {
  const text = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf-8').replace(/\r\n/g, '\n');
  const body = fill(text.slice(text.indexOf('\n## ') + 1)).trim();
  return `<!-- lifecycle-begin -->\n${body}\n- Session start: run \`node "${path.join(root, 'skills', 'prime', 'run.js')}" --text\` and act on it.\n- Advisors and skills: ~/.agents/skills, plus custom agents (architect, product, qa, reviewer, researcher).\n<!-- lifecycle-end -->`;
}

function upsertBlock(file, block) {
  const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : '';
  const re = /<!-- lifecycle-begin -->[\s\S]*?<!-- lifecycle-end -->/;
  write(file, re.test(cur) ? cur.replace(re, () => block) : `${cur}${cur && !cur.endsWith('\n') ? '\n' : ''}${cur ? '\n' : ''}${block}\n`);
}

const toml = (s) => {
  if (s.includes("'''")) throw new Error("agent text may not contain '''");
  return `'''\n${s}\n'''`;
};

exportSkills();
if (target === 'codex' || target === 'all') {
  for (const a of advisors()) {
    writeAgent(path.join(home, '.codex', 'agents', `${a.name}.toml`),
      `# ${AGENT_MARK} from ${path.join(root, 'agents')}\nname = ${JSON.stringify(a.name)}\ndescription = ${JSON.stringify(a.description)}\ndeveloper_instructions = ${toml(a.body)}\n`);
  }
  upsertBlock(path.join(home, '.codex', 'AGENTS.md'), rulesBlock());
}
if (target === 'cursor' || target === 'all') {
  for (const a of advisors()) {
    writeAgent(path.join(home, '.cursor', 'agents', `${a.name}.md`),
      `---\nname: ${a.name}\ndescription: ${a.description}\nreadonly: ${a.readonly}\n---\n<!-- ${AGENT_MARK} -->\n\n${a.body}\n`);
  }
  console.log(`Cursor has no user-rules file: paste this once into Settings → Rules → User Rules:\n\n${rulesBlock()}\n`);
}
console.log(`${dry ? 'would write' : 'wrote'} ${log.length} files under ${home}`);
