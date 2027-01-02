'use strict';
/**
 * Pure text edits for the shared files that live on the default branch only:
 * work-state.md (board), history.md, decisions.md, lessons.md. No I/O, no git.
 * Every edit keeps the file's line endings and only touches its own fence.
 */

const TRACKS = ['patch', 'task', 'feature', 'spike'];
const MARK = { inbox: '.', ready: ' ', active: '~', waiting: '?', done: 'x' };
const LINE = /^- \[( |~|\?|x|\.)\] \*\*([a-z0-9][a-z0-9._-]*)\*\*(?: \((patch|task|feature|spike)\))? — (.*)$/;
const SLUG = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const BOARD = 'lifecycle:board';
const DONE = 'lifecycle:done';
const DONE_KEEP = 30;

const eolOf = (text) => (text.includes('\r\n') ? '\r\n' : '\n');
const oneLine = (s) => String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').trim();
const clean = (s) => oneLine(s).replace(/\s*\|\s*/g, ' / ');

function today() {
  return new Date().toISOString().slice(0, 10);
}

/** UTC minute, the `seen:`/`since:` stamp. */
function now() {
  return `${new Date().toISOString().slice(0, 16)}Z`;
}

/** A board stamp in ms: `YYYY-MM-DD` (UTC midnight), `…THH:MMZ`, or a pre-Z `…THH:MM` read as UTC. 0 when absent. */
function stamp(v) {
  if (!v) return 0;
  return Date.parse(/T\d\d:\d\d$/.test(v) ? `${v}Z` : v) || 0;
}

/** A slug from free text; non-Latin or empty text gets a dated one. Unique against `taken`. */
function slugify(text, taken = []) {
  const base = oneLine(text).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').split('-').filter(Boolean).slice(0, 5).join('-').slice(0, 40).replace(/-+$/, '')
    || `drop-${now().replace(/\D/g, '').slice(2)}`;
  let s = base;
  for (let n = 2; taken.includes(s); n++) s = `${base}-${n}`;
  return s;
}

function parseLine(line) {
  const m = LINE.exec(line.trim());
  if (!m) return null;
  const [title, ...pairs] = m[4].split(' | ');
  const fields = {};
  for (const p of pairs) {
    const i = p.indexOf(': ');
    if (i > 0) fields[p.slice(0, i).trim()] = p.slice(i + 2).trim();
  }
  return { mark: m[1], slug: m[2], track: m[3] || null, title: title.trim(), fields };
}

const ORDER = ['branch', 'by', 'since', 'seen', 'after', 'waits', 'next', 'pr', 'done'];
function formatLine(item) {
  const keys = Object.keys(item.fields).sort((a, b) => {
    const ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const tail = keys.filter((k) => item.fields[k]).map((k) => ` | ${k}: ${item.fields[k]}`).join('');
  return `- [${item.mark}] **${item.slug}**${item.track ? ` (${item.track})` : ''} — ${item.title}${tail}`;
}

function fenceRe(name) {
  return new RegExp(`(<!-- ${name}-begin -->\\r?\\n)([\\s\\S]*?)(<!-- ${name}-end -->)`);
}

/** Returns the lines inside a fence, adding the fence (as a section) when missing. */
function readFence(text, name, heading) {
  const eol = eolOf(text);
  if (!fenceRe(name).test(text)) {
    const sep = text && !text.endsWith(eol) ? eol : '';
    text = `${text}${sep}${eol}## ${heading}${eol}${eol}<!-- ${name}-begin -->${eol}<!-- ${name}-end -->${eol}`;
  }
  const m = fenceRe(name).exec(text);
  const lines = m[2].split(/\r?\n/).filter((l) => l.trim() !== '');
  return { text, lines };
}

function writeFence(text, name, lines) {
  const eol = eolOf(text);
  const body = lines.length ? lines.join(eol) + eol : '';
  return text.replace(fenceRe(name), (_, a, __, c) => `${a}${body}${c}`);
}

function loadBoard(text) {
  let r = readFence(text || '# Work State\n', BOARD, 'Board');
  const d = readFence(r.text, DONE, 'Done');
  const items = r.lines.map(parseLine);
  return { text: d.text, items, raw: r.lines, done: d.lines };
}

function find(board, slug) {
  const i = board.items.findIndex((it) => it && it.slug === slug);
  return i < 0 ? null : { i, item: board.items[i] };
}

function save(board, items, done) {
  const lines = board.raw.map((l, i) => (board.items[i] ? null : l)).filter((l) => l !== null); // keep foreign lines
  const out = [...items.map(formatLine), ...lines];
  let text = writeFence(board.text, BOARD, out);
  if (done) text = writeFence(text, DONE, done.slice(0, DONE_KEEP));
  return text;
}

function fail(msg) {
  const e = new Error(msg);
  e.code = 'BOARD';
  throw e;
}

function checkSlug(slug) {
  if (!SLUG.test(slug || '')) fail(`bad slug "${slug}": use lowercase letters, digits, . _ -`);
}

/**
 * Apply one board operation. Returns the new work-state text.
 * ops: add, start, next, wait, pr, release, done
 */
function apply(text, op, a) {
  const board = loadBoard(text);
  const items = board.items.filter(Boolean);
  const date = a.date || today();
  if (op === 'inbox') {
    if (!clean(a.text)) fail('inbox needs the text');
    a = { ...a, slug: slugify(a.text, [...items.map((i) => i.slug), ...board.done.map((l) => (parseLine(l) || {}).slug)]) };
    items.push({ mark: MARK.inbox, slug: a.slug, track: null, title: clean(a.text), fields: {} });
    return save(board, items);
  }
  checkSlug(a.slug);
  const hit = items.find((it) => it.slug === a.slug);

  if (op === 'add' && hit && hit.mark === MARK.inbox) { // triage: an inbox drop becomes a sized item
    if (!TRACKS.includes(a.track)) fail(`track must be one of ${TRACKS.join(', ')}`);
    Object.assign(hit, { mark: MARK.ready, track: a.track, title: clean(a.title) || hit.title });
    return save(board, items);
  }
  if (op === 'add' || (op === 'start' && !hit)) {
    if (hit) fail(`${a.slug} is already on the board`);
    if (board.done.some((l) => (parseLine(l) || {}).slug === a.slug)) fail(`${a.slug} is already done; pick a new slug`);
    if (!TRACKS.includes(a.track)) fail(`track must be one of ${TRACKS.join(', ')}`);
    if (!clean(a.title)) fail('a new item needs --title');
    items.push({ mark: MARK.ready, slug: a.slug, track: a.track, title: clean(a.title), fields: {} });
    if (op === 'add') return save(board, items);
  }

  const it = items.find((x) => x.slug === a.slug);
  if (!it) fail(`${a.slug} is not on the board (add it with --track and --title)`);
  const held = it.mark === MARK.active || it.mark === MARK.waiting;
  if (op !== 'drop' && op !== 'set' && it.mark === MARK.inbox) fail(`${a.slug} is an inbox drop; size it first (add ${a.slug} --track <t>)`);
  if (op === 'start' && a.takeover && (it.fields.seen || it.fields.since) !== a.expect) fail(`${a.slug} became active again; take another item`);
  if (op === 'start' || (held && ['next', 'wait', 'pr', 'set'].includes(op))) it.fields.seen = a.seen || now();

  switch (op) {
    case 'start': {
      const mine = Boolean(a.here) && it.fields.branch === a.branch; // re-claim from the claiming branch only
      if (held && !mine && !a.takeover) {
        fail(`${a.slug} is taken: branch ${it.fields.branch || '?'} by ${it.fields.by || '?'} since ${it.fields.since || '?'}`);
      }
      if (a.track && TRACKS.includes(a.track)) it.track = a.track;
      it.mark = MARK.active;
      Object.assign(it.fields, { branch: a.branch, by: clean(a.by), since: mine ? it.fields.since || date : a.date || now() });
      break;
    }
    case 'set': // after / waits / title / track / before (priority); an empty value clears a field
      if (a.before) {
        const to = items.findIndex((x) => x.slug === a.before);
        if (to < 0) fail(`${a.before} is not on the board`);
        items.splice(items.indexOf(it), 1);
        items.splice(items.findIndex((x) => x.slug === a.before), 0, it);
      }
      if (a.track !== undefined && !TRACKS.includes(a.track)) fail(`track must be one of ${TRACKS.join(', ')}`);
      if (a.track) it.track = a.track;
      if (clean(a.title)) it.title = clean(a.title);
      for (const k of ['after', 'waits']) {
        if (a[k] === undefined) continue;
        const v = k === 'after' ? clean(a[k]).split(/[\s,]+/).filter(Boolean).join(',') : clean(a[k]);
        if (k === 'after') {
          for (const s of v.split(',').filter(Boolean)) {
            checkSlug(s);
            if (!items.some((x) => x.slug === s) && !board.done.some((l) => (parseLine(l) || {}).slug === s)) fail(`after: ${s} is neither on the board nor done`);
          }
        }
        if (v) it.fields[k] = v;
        else delete it.fields[k];
      }
      break;
    case 'drop':
      if (held && !a.takeover) fail(`${a.slug} is held by ${it.fields.by || '?'}; release it first`);
      return save(board, items.filter((x) => x !== it));
    case 'next':
      it.fields.next = clean(a.text);
      if (it.mark === MARK.waiting) it.mark = MARK.active;
      break;
    case 'wait':
      if (!clean(a.text)) fail('wait needs the question for the owner');
      it.mark = MARK.waiting;
      it.fields.next = `O: ${clean(a.text)}`;
      break;
    case 'pr':
      it.fields.pr = clean(a.text);
      break;
    case 'release':
      it.mark = MARK.ready;
      for (const k of ['branch', 'by', 'since', 'seen']) delete it.fields[k];
      break;
    case 'done': {
      const rest = items.filter((x) => x !== it);
      const line = formatLine({ ...it, mark: MARK.done, fields: { branch: it.fields.branch, pr: it.fields.pr, done: date } });
      return save(board, rest, [line, ...board.done]);
    }
    default:
      fail(`unknown op ${op}`);
  }
  return save(board, items);
}

/** Insert one line right after the first `---` separator (newest first), as history.md does. */
function prepend(text, line, header) {
  const eol = eolOf(text || '\n');
  if (!text) text = `${header}${eol}${eol}---${eol}`;
  const sep = /(^|\r?\n)---\r?\n/.exec(text);
  if (!sep) return `${text}${text.endsWith(eol) ? '' : eol}${oneLine(line)}${eol}`;
  const at = sep.index + sep[0].length;
  return `${text.slice(0, at)}${oneLine(line)}${eol}${text.slice(at)}`;
}

/** Append one line at the end (oldest first), as decisions.md does. */
function append(text, line, header) {
  const eol = eolOf(text || '\n');
  if (!text) text = `${header}${eol}${eol}`;
  return `${text}${text.endsWith(eol) ? '' : eol}${oneLine(line)}${eol}`;
}

/** Remove one exact line (e.g. a processed lesson); fails when it isn't there. */
function dropLine(text, line) {
  const eol = eolOf(text || '\n');
  const lines = (text || '').split(/\r?\n/);
  const i = lines.findIndex((l) => l.trim() === oneLine(line));
  if (i < 0) fail('line not found');
  lines.splice(i, 1);
  return lines.join(eol);
}

/** Slugs that are done: in the Done fence, or no longer on the board at all. */
function isDone(b, slug) {
  return !b.items.some((i) => i && i.slug === slug) || b.done.some((l) => (parseLine(l) || {}).slug === slug);
}

/** Why a ready item can't start yet ('' when it can): open `after:` items or a `waits:` reason. */
function blocker(b, item) {
  if (item.mark !== MARK.ready || !item.track) return item.mark === MARK.inbox ? 'inbox' : item.mark === MARK.ready ? 'not sized' : 'held';
  const open = (item.fields.after || '').split(',').filter((s) => s && !isDone(b, s));
  if (open.length) return `after ${open.join(', ')}`;
  return item.fields.waits ? `waits: ${item.fields.waits}` : '';
}

/** Open work in pre-4.2 sections: unchecked lines in other fences, Ready lines, unfinished Features rows. */
function legacyOpen(text) {
  const out = [];
  const fence = /<!-- lifecycle:([a-z]+)-begin -->\r?\n([\s\S]*?)<!-- lifecycle:\1-end -->/g;
  for (let m; (m = fence.exec(text || ''));) {
    const [, name, body] = m;
    if (name === 'board' || name === 'done') continue;
    for (const l of body.split(/\r?\n/)) {
      const t = l.trim();
      const box = /^- \[ \] (.+)/.exec(t);
      if (box) out.push(box[1]);
      else if (name === 'ready' && /^- [^\s(]/.test(t)) out.push(t.slice(2));
      else if (name === 'features' && t.startsWith('|')) {
        const c = t.split('|').slice(1, -1).map((x) => x.trim());
        if (c.length > 1 && /[a-z]/i.test(c[0]) && !/^[-(]/.test(c[0].replace(/\*\*/g, '')) && !/^feature$/i.test(c[0]) && !c.slice(1).every((x) => x === '✅')) out.push(`feature ${c[0]} (open in the old Features table)`);
      }
    }
  }
  return out.map((t) => t.replace(/\*\*/g, '')).filter((t) => !t.startsWith('(')); // template placeholders
}

module.exports = { apply, prepend, append, dropLine, parseLine, formatLine, loadBoard, blocker, legacyOpen, slugify, stamp, today, now, TRACKS, MARK, SLUG };
