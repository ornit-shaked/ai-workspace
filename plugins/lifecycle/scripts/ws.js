#!/usr/bin/env node
'use strict';
/**
 * ws — the shared board and memory, kept on the default branch for every agent and worktree.
 *
 *   ws.js [list]                                   board as the default branch has it now
 *   ws.js take  [--track <t>]                      claim the first item that can start (or a silent claim); exit 3 when none
 *   ws.js inbox "<text>"                           drop anything in; triage sizes or routes it later
 *   ws.js add   <slug> --track <t> --title "<t>"   new ready item, or size an inbox drop
 *   ws.js set   <slug> [--after a,b] [--waits "<why>"] [--before <slug>] [--title "<t>"] [--track <t>]   "" clears
 *   ws.js drop  <slug>                             remove an item (a routed or duplicate drop)
 *   ws.js note  <slug> "<text>" | notes <slug>     add a line to / print the item's notes file (O's feedback, where to resume)
 *   ws.js checkpoint                               record this branch's state without an LLM: push it, refresh a stale note (SessionEnd runs it)
 *   ws.js recent [n]                               the last n PRs merged into the default branch (what happened lately)
 *   ws.js migrate                                  once: old sections archived, their open work to the inbox; launcher + routine block
 *   ws.js start <slug> [--track <t> --title "<t>"] [--branch <b>] [--no-worktree]
 *                                                  claim it; open a worktree unless already on a branch
 *   ws.js next  <slug> "<next step>"               progress note other agents (and you) see
 *   ws.js wait  <slug> "<question for the owner>"  mark it waiting on the owner
 *   ws.js pr    <slug> <#n|url>                    record the PR
 *   ws.js release <slug> | done <slug>             give it back | finish it
 *   ws.js sync                                     record PRs and finish merged items, found by branch
 *   ws.js log "<topic> | <outcome>"                history line (kept for old projects; merged PRs are the history now)
 *   ws.js decide "<area> | <decision>"             owner decision (only what the owner said)
 *   ws.js lesson "<tag> | <lesson>"                lesson inbox line
 *   ws.js drop-lesson "<exact line>"               remove a processed lesson (dream)
 *
 * Writes go straight to the default branch (see lib/git.js); branches never edit these files.
 */
const fs = require('fs');
const path = require('path');
const board = require('../lib/board');
const view = require('../lib/view');
const routine = require('../lib/routine');
const { agentName } = require('../lib/agent');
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
  const { lines } = view.lines(c, cfg, b, { max: 50 });
  console.log(lines.length ? lines.join('\n') : 'board: empty');
}

/** Record PRs and finish merged items: by the branch's PR on GitHub, else (recorded PR only) by git ancestry. */
function sync(c, cfg, { quiet } = {}) {
  fetchBase(c);
  const items = board.loadBoard(readShared(c, cfg.files.board, { fetch: false })).items.filter(Boolean);
  const base = baseRef(c);
  let n = 0;
  for (const i of items.filter((x) => x.fields.branch || x.fields.pr)) {
    const found = github.prForBranch(c, i.fields.branch);
    // a branch reused for a new item must not inherit the last item's PR
    const pr = found && (`#${found.number}` === i.fields.pr || board.stamp(found.created) >= board.stamp(i.fields.since)) ? found : null;
    let merged = pr ? pr.merged : i.fields.pr ? github.prMerged(c, i.fields.pr) : null;
    if (merged === null && i.fields.pr) { // no GitHub: a recorded PR's branch inside the default branch
      const br = i.fields.branch;
      const ref = br && (tryGit(['rev-parse', '--verify', '-q', `refs/remotes/${c.remote}/${br}`], { cwd: c.cwd }) || tryGit(['rev-parse', '--verify', '-q', `refs/heads/${br}`], { cwd: c.cwd }));
      merged = Boolean(ref) && isAncestor(c, ref, base);
    }
    try {
      if (pr && !i.fields.pr) boardEdit(c, cfg, 'pr', { slug: i.slug, text: `#${pr.number}`, seen: i.fields.seen }, `board: pr ${i.slug}`);
      if (merged) {
        boardEdit(c, cfg, 'done', { slug: i.slug }, `board: done ${i.slug} (merged)`);
        n++;
        if (!quiet) console.log(`done ${i.slug} (merged)`);
      }
    } catch (e) {
      process.stderr.write(`note: ${i.slug}: ${e.message}\n`);
    }
  }
  if (!quiet && !n) console.log('sync: nothing merged');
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
  const a = { slug, track: opt.track, title: opt.title, branch, by: agentName(opt.by), here: onBranch && branch === c.branch, takeover: opt.takeover, expect: opt.expect };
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
  printNotes(c, cfg, slug);
}

function notesFile(cfg, slug) {
  return `${cfg.files.notes}/${slug}.md`;
}

/** The item's notes as the default branch has them (O may edit them there directly). */
function printNotes(c, cfg, slug, { always } = {}) {
  const t = readShared(c, notesFile(cfg, slug), { fetch: false }).trim();
  if (t) console.log(`\nNotes for ${slug} (${notesFile(cfg, slug)}; read them again after a compact):\n${t}`);
  else if (always) console.log(`no notes for ${slug} (${notesFile(cfg, slug)})`);
}

/** What happened lately: merged PRs from GitHub, else first-parent commits on the default branch. */
function recent(c, n) {
  fetchBase(c);
  const prs = github.recentMerged(c, c.base, n);
  if (prs) return console.log(prs.length ? prs.map((p) => `${p.merged} #${p.number} ${p.title}${p.branch ? ` (${p.branch})` : ''}`).join('\n') : 'no merged PRs yet');
  console.log(tryGit(['log', '--first-parent', '--no-merges', `-${n}`, '--format=%cs %s', baseRef(c)], { cwd: c.cwd }) || 'no history');
}

/**
 * The branch's state, recorded without an LLM (SessionEnd hook, /clear, or by hand): push committed
 * work so others can see and continue it; claim an unclaimed branch; refresh a note older than the last commit.
 */
function checkpoint(c, cfg) {
  if (!c.branch || c.branch === 'HEAD' || c.branch === c.base) return console.log('checkpoint: not on a work branch');
  const b = board.loadBoard(readShared(c, cfg.files.board));
  let item = b.items.find((i) => i && i.fields.branch === c.branch);
  const ahead = Number(tryGit(['rev-list', '--count', `${baseRef(c)}..HEAD`], { cwd: c.cwd }) || 0);
  if (!item && !ahead) return console.log('checkpoint: nothing to record');
  const dirty = (tryGit(['status', '--porcelain'], { cwd: c.cwd }) || '').split('\n').filter(Boolean).length;
  let pushed = false;
  if (ahead && c.remote) pushed = tryGit(['push', '-q', '-u', c.remote, `HEAD:refs/heads/${c.branch}`], { cwd: c.cwd, timeout: 60000 }) !== null;
  const subject = tryGit(['log', '-1', '--format=%s'], { cwd: c.cwd }) || '';
  if (!item) {
    const slug = board.slugify(c.branch.replace(/^.*\//, ''), b.items.filter(Boolean).map((i) => i.slug));
    boardEdit(c, cfg, 'start', { slug, track: 'task', title: subject || c.branch, branch: c.branch, by: agentName(), here: true }, `board: checkpoint claims ${c.branch}`);
    item = { slug, fields: {} };
  }
  const tip = Number(tryGit(['log', '-1', '--format=%ct'], { cwd: c.cwd }) || 0) * 1000;
  const left = dirty ? `; ${dirty} uncommitted file(s) in ${c.cwd}` : '';
  if (tip - 6e4 > board.stamp(item.fields.seen || item.fields.since)) { // stamps are to the minute
    boardEdit(c, cfg, 'next', { slug: item.slug, text: `resume from "${subject}"${pushed ? ' (pushed)' : ahead ? ' (not pushed)' : ''}${left} [auto]` }, `board: checkpoint ${item.slug}`);
  } else if (left && item.mark === board.MARK.active && !/\[auto\]$/.test(item.fields.next || '')) {
    boardEdit(c, cfg, 'next', { slug: item.slug, text: `${item.fields.next || item.title}${left} [auto]` }, `board: checkpoint ${item.slug}`);
  }
  console.log(`checkpoint ${item.slug}: ${ahead} commit(s) ahead${pushed ? ', pushed' : ''}${dirty ? `, ${dirty} uncommitted` : ''}`);
}

/** Claim the first item that can start; if none, the oldest silent claim (its branch carries on). */
function take(c, cfg, opt) {
  sync(c, cfg, { quiet: true });
  const b = board.loadBoard(readShared(c, cfg.files.board, { fetch: false }));
  const g = view.classify(c, cfg, b);
  const fits = (i) => !opt.track || i.track === opt.track;
  const next = g.startable.find(fits);
  if (next) return start(c, cfg, next.slug, opt);
  const fresh = (i) => (i.fields.branch && c.remote && tryGit(['fetch', '-q', c.remote, `+refs/heads/${i.fields.branch}:refs/remotes/${c.remote}/${i.fields.branch}`], { cwd: c.cwd }), view.isStale(c, cfg, i)); // its latest pushed commit counts
  const silent = g.inProgress.filter((i) => fits(i) && view.isStale(c, cfg, i) && fresh(i)).sort((x, y) => view.lastActive(c, x) - view.lastActive(c, y))[0];
  if (silent) {
    console.log(`taking over ${silent.slug}: no activity for ${cfg.leaseHours}h (was ${silent.fields.by || '?'}); next: ${silent.fields.next || '-'}`);
    return start(c, cfg, silent.slug, { ...opt, branch: silent.fields.branch, takeover: true, expect: silent.fields.seen || silent.fields.since });
  }
  const why = [...g.blocked.map((i) => `${i.slug}: ${board.blocker(b, i)}`), ...(g.inbox.length ? [`${g.inbox.length} inbox drop(s) to triage`] : [])];
  console.log(`nothing to start${why.length ? ` (${why.join('; ')})` : ''}`);
  process.exit(3);
}

/**
 * Once per project (idempotent): pre-4.2 sections go to the archive and their open work to the
 * inbox; the launcher and the routine block land on the default branch for hookless sessions.
 */
function migrate(c, cfg) {
  const has = (f) => Boolean(readShared(c, f, { fetch: false }));
  const agentFile = routine.target(has);
  let moved = '';
  let drops = [];
  const edits = {
    [cfg.files.board]: (t) => {
      const b = board.loadBoard(t);
      const fence = (n) => new RegExp(`<!-- lifecycle:${n}-begin -->[\\s\\S]*?<!-- lifecycle:${n}-end -->`);
      const title = (/^# .*$/m.exec(t) || ['# Work State'])[0];
      moved = b.text.replace(fence('board'), '').replace(fence('done'), '').replace(title, '').replace(/^The shared board[\s\S]*?(\n\s*\n|$)/m, '').replace(/^## (Board|Done)\s*$/gm, '').trim();
      if (!moved) return t;
      drops = board.legacyOpen(t).filter((d) => !b.items.some((i) => i && d.includes(i.slug)));
      const fenced = (n, ls) => `<!-- lifecycle:${n}-begin -->\n${ls.map((l) => `${l}\n`).join('')}<!-- lifecycle:${n}-end -->`;
      let out = `${title}\n\nThe shared board: changes only through \`ws.js\`, on the default branch. Older sections: ${cfg.files.archive}.\n\n## Board\n\n${fenced('board', b.raw)}\n\n## Done\n\n${fenced('done', b.done)}\n`;
      for (const d of drops) out = board.apply(out, 'inbox', { text: d.length > 140 ? `${d.slice(0, 110)}… (whole: archive)` : d });
      return out;
    },
    [cfg.files.archive]: (t) => (moved ? `${t || '# Work-state sections archived by ws.js migrate\n'}\n## ${board.today()}\n\n${moved}\n` : t),
    [routine.LAUNCHER]: () => routine.launcherText(),
    [agentFile]: (t) => routine.withBlock(t),
  };
  const r = updateShared(c, edits, 'board: migrate to 4.2');
  const what = [moved && `old sections in ${cfg.files.archive}`, drops.length && `${drops.length} open lines in the inbox`, `${routine.LAUNCHER} and the routine in ${agentFile}`].filter(Boolean).join(', ');
  console.log(r.changed ? `migrated on ${where(c, r)}: ${what}` : 'migrate: nothing to change');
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
      case 'take':
        return take(c, cfg, opt);
      case 'recent':
        return recent(c, Number(slug) || 10);
      case 'checkpoint':
        return checkpoint(c, cfg);
      case 'notes':
        board.apply(readShared(c, cfg.files.board), 'set', { slug }); // the item must exist
        return printNotes(c, cfg, slug, { always: true });
      case 'migrate':
        return migrate(c, cfg);
      case 'inbox': {
        const r = boardEdit(c, cfg, 'inbox', { text: pos.join(' ') }, 'board: inbox');
        return console.log(`in the inbox on ${where(c, r)}`);
      }
      case 'note': {
        if (!text.trim()) die('note needs a line');
        board.apply(readShared(c, cfg.files.board), 'set', { slug }); // the item must exist
        const r = updateShared(c, { [notesFile(cfg, slug)]: (t) => board.prepend(t, `${date} | ${text}`, `# ${slug}\n\nO's feedback and details for this item, newest first. O may edit this file directly on the default branch.`) }, `memory: note ${slug}`);
        return console.log(`note written to ${notesFile(cfg, slug)} on ${where(c, r)}`);
      }
      case 'set':
      case 'drop':
      case 'add':
      case 'next':
      case 'wait':
      case 'pr':
      case 'release':
      case 'done': {
        const r = boardEdit(c, cfg, cmd, { slug, track: opt.track, title: opt.title, text, after: opt.after, waits: opt.waits, before: opt.before }, `board: ${cmd} ${slug}`);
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
