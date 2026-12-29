#!/usr/bin/env node
'use strict';
/**
 * ws — the shared board and memory, kept on the default branch for every agent and worktree.
 *
 *   ws.js [list]                                   board as the default branch has it now
 *   ws.js add   <slug> --track <t> --title "<t>"   new ready item
 *   ws.js start <slug> [--track <t> --title "<t>"] [--branch <b>] [--no-worktree]
 *                                                  claim it; open a worktree unless already on a branch
 *   ws.js next  <slug> "<next step>"               progress note other agents (and you) see
 *   ws.js wait  <slug> "<question for the owner>"  mark it waiting on the owner
 *   ws.js pr    <slug> <#n|url>                    record the PR
 *   ws.js release <slug> | done <slug>             give it back | finish it
 *   ws.js sync                                     finish items whose PR merged
 *   ws.js log "<topic> | <outcome>"                history line
 *   ws.js decide "<area> | <decision>"             owner decision (only what the owner said)
 *   ws.js lesson "<tag> | <lesson>"                lesson inbox line
 *   ws.js drop-lesson "<exact line>"               remove a processed lesson (dream)
 *
 * Writes go straight to the default branch (see lib/git.js); branches never edit these files.
 */
const fs = require('fs');
const path = require('path');
const board = require('../lib/board');
const { ctx, tryGit, git, fetchBase, baseRef, readShared, updateShared, isAncestor } = require('../lib/git');
const config = require('../lib/config');
const github = require('../lib/github');

function parseArgs(argv) {
  const pos = [];
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      if (k.startsWith('no-')) opt[k.slice(3)] = false;
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) opt[k] = argv[++i];
      else opt[k] = true;
    } else pos.push(a);
  }
  return { cmd: pos[0] || 'list', pos: pos.slice(1), opt };
}

function agentName(opt) {
  if (opt.by) return opt.by;
  const e = process.env;
  if (e.LIFECYCLE_AGENT) return e.LIFECYCLE_AGENT;
  if (e.CLAUDECODE || e.CLAUDE_CODE_ENTRYPOINT) return 'claude';
  if (Object.keys(e).some((k) => k.startsWith('CODEX_'))) return 'codex';
  if (e.CURSOR_AGENT || e.CURSOR_TRACE_ID) return 'cursor';
  if (Object.keys(e).some((k) => k.startsWith('DEVIN'))) return 'devin';
  return 'agent';
}

function die(msg, code = 1) {
  process.stderr.write(`ws: ${msg}\n`);
  process.exit(code);
}

function boardEdit(c, cfg, op, a, message) {
  const r = updateShared(c, { [cfg.files.board]: (t) => board.apply(t, op, a) }, message);
  return r;
}

function where(c, r) {
  return r.pushed ? `${c.remote}/${c.base}` : c.base;
}

function list(c, cfg) {
  sync(c, cfg, { quiet: true });
  const b = board.loadBoard(readShared(c, cfg.files.board, { fetch: false }));
  const items = b.items.filter(Boolean);
  if (!items.length) return console.log('board: empty');
  const stale = Date.now() - cfg.staleDays * 864e5;
  const groups = [['~', 'in progress'], ['?', 'waiting on owner'], [' ', 'ready']];
  for (const [mark, label] of groups) {
    const g = items.filter((i) => i.mark === mark);
    if (!g.length) continue;
    console.log(`${label}:`);
    for (const i of g) {
      const f = i.fields;
      const old = f.since && Date.parse(f.since) < stale ? ' (stale)' : '';
      const who = f.branch ? ` [${f.branch}${f.by ? ', ' + f.by : ''}${old}]` : '';
      console.log(`  ${i.slug} (${i.track}) ${i.title}${who}${f.next ? ' — ' + f.next : ''}${f.pr ? ' ' + f.pr : ''}`);
    }
  }
}

/** Finish in-progress items whose PR merged (GitHub) or whose branch is inside the default branch. */
function sync(c, cfg, { quiet } = {}) {
  fetchBase(c);
  const items = board.loadBoard(readShared(c, cfg.files.board, { fetch: false })).items.filter(Boolean);
  const base = baseRef(c);
  const merged = items.filter((i) => {
    if (!i.fields.pr) return false;
    const viaGh = github.prMerged(c, i.fields.pr);
    if (viaGh !== null) return viaGh;
    const br = i.fields.branch;
    const ref = br && (tryGit(['rev-parse', '--verify', '-q', `refs/remotes/${c.remote}/${br}`], { cwd: c.cwd }) || tryGit(['rev-parse', '--verify', '-q', `refs/heads/${br}`], { cwd: c.cwd }));
    return Boolean(ref) && isAncestor(c, ref, base);
  });
  for (const i of merged) {
    try {
      boardEdit(c, cfg, 'done', { slug: i.slug }, `board: done ${i.slug} (merged)`);
      if (!quiet) console.log(`done ${i.slug} (merged)`);
    } catch (e) {
      process.stderr.write(`note: ${i.slug}: ${e.message}\n`);
    }
  }
  if (!quiet && !merged.length) console.log('sync: nothing merged');
}

function excludeWorktrees(c) {
  const common = git(['rev-parse', '--git-common-dir'], { cwd: c.cwd });
  const file = path.resolve(c.cwd, common, 'info', 'exclude');
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : '';
  if (!/^\/?\.worktrees\/?$/m.test(text)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, `${text && !text.endsWith('\n') ? '\n' : ''}.worktrees/\n`);
  }
}

function mainRoot(c) {
  const list = git(['worktree', 'list', '--porcelain'], { cwd: c.cwd });
  return /^worktree (.+)$/m.exec(list)[1];
}

function start(c, cfg, slug, opt) {
  const onBranch = c.branch && c.branch !== 'HEAD' && c.branch !== c.base;
  if (!onBranch && opt.worktree === false) die(`you are on ${c.branch}; --no-worktree needs a mission branch checked out`);
  const branch = opt.branch || (onBranch ? c.branch : slug);
  const a = { slug, track: opt.track, title: opt.title, branch, by: agentName(opt), here: onBranch && branch === c.branch };
  const r = boardEdit(c, cfg, 'start', a, `board: start ${slug}`);
  if (onBranch || opt.worktree === false) {
    return console.log(`claimed ${slug} on ${where(c, r)}; work on branch ${branch} here`);
  }
  const dir = path.join(mainRoot(c), '.worktrees', slug);
  try {
    excludeWorktrees(c);
    if (fs.existsSync(dir)) throw new Error(`${dir} already exists`);
    const exists = tryGit(['rev-parse', '--verify', '-q', `refs/heads/${branch}`], { cwd: c.cwd });
    git(['worktree', 'add', '-q', ...(exists ? [dir, branch] : ['--no-track', '-b', branch, dir, baseRef(c)])], { cwd: c.cwd });
  } catch (e) {
    boardEdit(c, cfg, 'release', { slug }, `board: release ${slug}`);
    die(`claim released, worktree failed: ${String(e.stderr || e.message).trim()}`);
  }
  console.log(`claimed ${slug} on ${where(c, r)}; worktree ${dir} (branch ${branch}). Work there: cd "${dir}"`);
}

function main() {
  const { cmd, pos, opt } = parseArgs(process.argv.slice(2));
  let c;
  try {
    c = ctx();
  } catch (e) {
    die(e.message);
  }
  const cfg = config.load(c.cwd);
  const slug = pos[0];
  const text = pos.slice(1).join(' ');
  const date = board.today();
  try {
    switch (cmd) {
      case 'list':
        return list(c, cfg);
      case 'sync':
        return sync(c, cfg);
      case 'start':
        return start(c, cfg, slug, opt);
      case 'add':
      case 'next':
      case 'wait':
      case 'pr':
      case 'release':
      case 'done': {
        const r = boardEdit(c, cfg, cmd, { slug, track: opt.track, title: opt.title, text }, `board: ${cmd} ${slug}`);
        return console.log(r.changed ? `${cmd} ${slug} on ${where(c, r)}` : `${cmd} ${slug}: no change`);
      }
      case 'log':
      case 'decide':
      case 'lesson': {
        const line = pos.join(' ');
        if (!line.trim()) die(`${cmd} needs a line`);
        const file = { log: cfg.files.history, decide: cfg.files.decisions, lesson: cfg.files.lessons }[cmd];
        const edit = cmd === 'decide'
          ? (t) => board.append(t, `${date} | ${line}`, '# Owner decisions\n\nOne line each, newest last; a newer line replaces an older one on the same subject.')
          : (t) => board.prepend(t, `${date} | ${line}`, cmd === 'log' ? '# Session History' : '# Lessons Inbox');
        const r = updateShared(c, { [file]: edit }, `memory: ${cmd}`);
        return console.log(`${cmd} written to ${file} on ${where(c, r)}`);
      }
      case 'drop-lesson': {
        const r = updateShared(c, { [cfg.files.lessons]: (t) => board.dropLine(t, pos.join(' ')) }, 'memory: drop lesson');
        return console.log(`dropped from ${cfg.files.lessons} on ${where(c, r)}`);
      }
      default:
        die(`unknown command ${cmd}; see the header of ${__filename}`, 2);
    }
  } catch (e) {
    die(e.message);
  }
}

main();
