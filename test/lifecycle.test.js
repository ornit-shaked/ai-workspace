'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

process.env.TZ = 'Asia/Jerusalem'; // board stamps are UTC; a non-UTC zone catches local-time parsing (children inherit it)

const L = path.join(__dirname, '..', 'plugins', 'lifecycle');
const board = require(path.join(L, 'lib', 'board.js'));

const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', LIFECYCLE_AGENT: 'test', CLAUDECODE: '' };
delete env.NODE_TEST_CONTEXT;
const git = (cwd, ...a) => execFileSync('git', a, { cwd, env, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const run = (cwd, script, ...a) => spawnSync(process.execPath, [path.join(L, script), ...a], { cwd, env, encoding: 'utf-8' });
const ws = (cwd, ...a) => run(cwd, 'scripts/ws.js', ...a);

/** A bare "remote" with two clones, like two machines or two agents. */
function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-'));
  git(dir, 'init', '-q', '--bare', '-b', 'master', 'remote.git');
  git(dir, 'clone', '-q', 'remote.git', 'a');
  const a = path.join(dir, 'a');
  fs.writeFileSync(path.join(a, 'work-state.md'), '# Work State\n');
  git(a, 'add', '.');
  git(a, 'commit', '-qm', 'init');
  git(a, 'push', '-q', 'origin', 'master');
  git(dir, 'clone', '-q', 'remote.git', 'b');
  return { dir, a, b: path.join(dir, 'b') };
}
const remoteFile = (repo, f) => (git(repo, 'fetch', '-q', 'origin'), git(repo, 'show', `origin/master:${f}`));

test('board: add, start, next, wait, pr, done round-trip and keeps CRLF', () => {
  let t = '# WS\r\n';
  t = board.apply(t, 'add', { slug: 'x', track: 'task', title: 'Do | x' });
  assert.match(t, /- \[ \] \*\*x\*\* \(task\) — Do \/ x\r\n/);
  t = board.apply(t, 'start', { slug: 'x', branch: 'x', by: 'claude', date: '2026-12-29' });
  t = board.apply(t, 'next', { slug: 'x', text: 'tests' });
  t = board.apply(t, 'wait', { slug: 'x', text: 'which?' });
  assert.match(t, /\[\?\] \*\*x\*\* \(task\) — Do \/ x \| branch: x \| by: claude \| since: 2026-12-29 \| seen: [\d:TZ-]+ \| next: O: which\?/);
  t = board.apply(t, 'pr', { slug: 'x', text: '#3' });
  t = board.apply(t, 'done', { slug: 'x', date: '2026-12-30' });
  assert.ok(!/\r?\n- \[\?\]/.test(t));
  assert.match(t, /<!-- lifecycle:done-begin -->\r\n- \[x\] \*\*x\*\* \(task\) — Do \/ x \| branch: x \| pr: #3 \| done: 2026-12-30\r\n/);
  assert.ok(!/[^\r]\n/.test(t), 'only CRLF line endings');
});

test('board: a held item cannot be claimed by another branch; bad input fails', () => {
  let t = board.apply('', 'start', { slug: 'y', track: 'patch', title: 'Y', branch: 'y', by: 'a' });
  assert.throws(() => board.apply(t, 'start', { slug: 'y', branch: 'y', by: 'b' }), /taken/);
  assert.doesNotThrow(() => board.apply(t, 'start', { slug: 'y', branch: 'y', by: 'a', here: true }));
  assert.throws(() => board.apply(t, 'add', { slug: 'Bad Slug', track: 'task', title: 't' }), /bad slug/);
  assert.throws(() => board.apply(t, 'add', { slug: 'z', track: 'epic', title: 't' }), /track/);
  t = board.apply(t, 'release', { slug: 'y' });
  assert.match(t, /- \[ \] \*\*y\*\* \(patch\) — Y\n/);
});

test('board: lines it does not understand stay in the fence', () => {
  const t0 = '<!-- lifecycle:board-begin -->\nsome note\n<!-- lifecycle:board-end -->\n';
  const t = board.apply(t0, 'add', { slug: 'n', track: 'spike', title: 'Q' });
  assert.match(t, /some note/);
  assert.match(t, /\*\*n\*\* \(spike\)/);
});

test('ws: claims land on the remote default branch and a second agent cannot take the same item', () => {
  const { a, b } = setup();
  assert.strictEqual(ws(a, 'add', 'feat-x', '--track', 'feature', '--title', 'X').status, 0);
  const r1 = ws(a, 'start', 'feat-x');
  assert.strictEqual(r1.status, 0, r1.stderr);
  assert.ok(fs.existsSync(path.join(a, '.worktrees', 'feat-x')), 'worktree created');
  assert.strictEqual(git(path.join(a, '.worktrees', 'feat-x'), 'branch', '--show-current'), 'feat-x');
  assert.match(remoteFile(a, 'work-state.md'), /\[~\] \*\*feat-x\*\* \(feature\) — X \| branch: feat-x \| by: test/);
  const r2 = ws(b, 'start', 'feat-x');
  assert.notStrictEqual(r2.status, 0);
  assert.match(r2.stderr, /taken/);
  assert.strictEqual(git(a, 'status', '--porcelain'), '', 'main checkout stays clean (fast-forwarded)');
  assert.match(fs.readFileSync(path.join(a, 'work-state.md'), 'utf-8'), /feat-x/);
});

test('ws: a stale local view retries on the new remote tip instead of overwriting it', () => {
  const { a, b } = setup();
  ws(b, 'add', 'one', '--track', 'task', '--title', 'One'); // b has not seen anything from a
  assert.strictEqual(ws(a, 'add', 'two', '--track', 'task', '--title', 'Two').status, 0);
  const r = ws(b, 'add', 'three', '--track', 'patch', '--title', 'Three');
  assert.strictEqual(r.status, 0, r.stderr);
  const t = remoteFile(a, 'work-state.md');
  for (const s of ['one', 'two', 'three']) assert.match(t, new RegExp(`\\*\\*${s}\\*\\*`));
});

test('ws: inside a branch it claims that branch, writes memory, and never touches the branch', () => {
  const { a } = setup();
  git(a, 'checkout', '-q', '-b', 'my-branch');
  const r = ws(a, 'start', 'fix-1', '--track', 'patch', '--title', 'Fix one');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /work on branch my-branch here/);
  assert.strictEqual(ws(a, 'log', 'fix-1 | fixed it').status, 0);
  assert.strictEqual(ws(a, 'decide', 'process | Every change starts from master').status, 0);
  assert.strictEqual(ws(a, 'lesson', 'howto | run tests with test.js').status, 0);
  assert.match(remoteFile(a, '.project-brain/memory/history.md'), /---\n\d{4}-\d{2}-\d{2} \| fix-1 \| fixed it$/);
  assert.match(remoteFile(a, '.project-brain/memory/decisions.md'), /\| process \| Every change starts from master$/);
  assert.match(remoteFile(a, '.project-brain/inbox/lessons.md'), /howto \| run tests/);
  assert.strictEqual(git(a, 'log', '--oneline', 'master..my-branch'), '', 'branch has no board commits');
  assert.strictEqual(git(a, 'status', '--porcelain'), '');
});

test('ws: sync finishes an item whose branch was merged', () => {
  const { a } = setup();
  git(a, 'checkout', '-q', '-b', 'm');
  assert.strictEqual(ws(a, 'start', 'm', '--track', 'patch', '--title', 'M', '--no-worktree').status, 0);
  fs.writeFileSync(path.join(a, 'f.txt'), 'x\n');
  git(a, 'add', 'f.txt');
  git(a, 'commit', '-qm', 'f');
  git(a, 'push', '-q', 'origin', 'm');
  ws(a, 'pr', 'm', 'local-merge');
  git(a, 'fetch', '-q', 'origin');
  git(a, 'checkout', '-q', 'master');
  git(a, 'merge', '-q', '--ff-only', 'origin/master');
  git(a, 'merge', '-q', '--no-edit', 'm');
  git(a, 'push', '-q', 'origin', 'master');
  const r = ws(a, 'sync');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /done m/);
  assert.match(remoteFile(a, 'work-state.md'), /- \[x\] \*\*m\*\* \(patch\) — M/);
});

test('ws: works without a remote (local worktrees share the branch ref)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-'));
  git(dir, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'README.md'), 'x\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'init');
  const r = ws(dir, 'start', 'loc', '--track', 'task', '--title', 'Local');
  assert.strictEqual(r.status, 0, r.stderr);
  const wt = path.join(dir, '.worktrees', 'loc');
  assert.match(git(wt, 'show', 'main:work-state.md'), /\*\*loc\*\*/);
  assert.match(fs.readFileSync(path.join(dir, 'work-state.md'), 'utf-8'), /\*\*loc\*\*/, 'main checkout fast-forwarded');
  assert.strictEqual(git(dir, 'status', '--porcelain'), '');
});

test('route: prints the size rule and a track checklist with script paths', () => {
  const all = run(__dirname, 'scripts/route.js');
  assert.match(all.stdout, /Size rule/);
  const patch = run(__dirname, 'scripts/route.js', 'patch').stdout;
  assert.match(patch, /claim \+ branch/);
  assert.ok(!/ask reviewer/.test(patch), 'a patch has no reviewer');
  assert.match(patch, /design check \[script, only if a review runner/, 'a patch gets the design check through a runner');
  assert.match(run(__dirname, 'scripts/route.js', 'feature').stdout, /approve spec \[ask architect\]/);
  assert.notStrictEqual(run(__dirname, 'scripts/route.js', 'epic').status, 0);
});

test('tracks.json: every advisor and skill a step names exists', () => {
  const T = require(path.join(L, 'tracks.json'));
  const agents = fs.readdirSync(path.join(L, 'agents')).map((f) => f.replace(/\.md$/, ''));
  const skills = fs.readdirSync(path.join(L, 'skills'));
  for (const t of Object.values(T.tracks)) {
    for (const s of t.phases.flatMap((p) => p.steps)) {
      assert.ok(Object.keys(T.modes).includes(s.mode), `${s.id} mode`);
      if (s.agent) for (const a of s.agent.split(' | ')) assert.ok(agents.includes(a), `agent ${a}`);
      if (s.skill) assert.ok(skills.includes(s.skill), `skill ${s.skill}`);
      if (s.run && s.run.startsWith('scripts/')) assert.ok(fs.existsSync(path.join(L, s.run.split(' ')[0].split('|')[0].replace(/ws\.js.*/, 'ws.js'))), s.run);
    }
  }
});

test('review: one prompt from skill, standard and checklist; any stdin runner; exit 3 without one', () => {
  const { a } = setup();
  const p = run(a, 'scripts/review.js', '--lens', 'design,footprint', '--print');
  assert.strictEqual(p.status, 0, p.stderr);
  for (const s of ['Apply only these lenses: design,footprint', '## Lenses, in this order', 'Domain primitives', '# checklists.md', 'SYSTEM']) assert.ok(p.stdout.includes(s), s);
  const cfg = (runner) => {
    fs.mkdirSync(path.join(a, '.ai-workspace'), { recursive: true });
    fs.writeFileSync(path.join(a, '.ai-workspace', 'lifecycle.json'), JSON.stringify({ review: { runner } }));
  };
  cfg(`"${process.execPath}" -e "process.stdin.pipe(process.stdout)"`);
  const r = run(a, 'scripts/review.js');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, run(a, 'scripts/review.js', '--print').stdout, 'the runner gets the prompt on stdin');
  cfg('agent');
  assert.strictEqual(run(a, 'scripts/review.js').status, 3);
  cfg('no-such-review-cli-xyz');
  const m = run(a, 'scripts/review.js');
  assert.strictEqual(m.status, 3);
  assert.match(m.stderr, /reviewer agent/);
  cfg(`"${process.execPath}" -e "process.exit(5)"`);
  assert.strictEqual(run(a, 'scripts/review.js').status, 3, 'a failing runner falls back to the agent');
  assert.strictEqual(run(a, 'scripts/review.js', '--base', 'no-such-ref').status, 2);
});

test('review: auto uses codex from PATH, but not inside a Codex session', { skip: process.platform === 'win32' }, () => {
  const { a } = setup();
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-bin-'));
  fs.writeFileSync(path.join(bin, 'codex'), '#!/bin/sh\ncat >/dev/null\necho REVIEWED\n', { mode: 0o755 });
  const go = (agent) => spawnSync(process.execPath, [path.join(L, 'scripts/review.js')], { cwd: a, encoding: 'utf-8', env: { ...env, LIFECYCLE_AGENT: agent, PATH: `${bin}${path.delimiter}${process.env.PATH}` } });
  const r = go('claude');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout.trim(), 'REVIEWED');
  assert.strictEqual(go('codex').status, 3);
  const home = spawnSync(process.execPath, [path.join(L, 'scripts/review.js')], { cwd: a, encoding: 'utf-8', env: { ...env, LIFECYCLE_AGENT: '', CLAUDECODE: '', CLAUDE_CODE_ENTRYPOINT: '', CODEX_HOME: bin, PATH: `${bin}${path.delimiter}${process.env.PATH}` } });
  assert.strictEqual(home.stdout.trim(), 'REVIEWED', 'CODEX_HOME alone is not a Codex session');
});

test('flow: docs/flow.html is current with tracks.json', () => {
  const r = run(__dirname, 'scripts/flow.js', '--check');
  assert.strictEqual(r.status, 0, r.stderr);
});

test('test.js: maps changed files to tests, skips docs-only, reports one line', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-'));
  git(dir, 'init', '-q', '-b', 'master');
  fs.mkdirSync(path.join(dir, 'src'));
  fs.mkdirSync(path.join(dir, 'test'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{"scripts":{"test":"node --test"}}');
  fs.writeFileSync(path.join(dir, 'src', 'a.js'), 'module.exports = 1;\n');
  fs.writeFileSync(path.join(dir, 'test', 'a.test.js'), "require('node:test')('a', () => {});\n");
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'init');
  fs.writeFileSync(path.join(dir, 'NOTES.md'), 'x\n');
  assert.match(run(dir, 'scripts/test.js', '--scope', 'affected').stdout, /SKIP affected: docs-only/);
  fs.writeFileSync(path.join(dir, 'src', 'a.js'), 'module.exports = 2;\n');
  assert.match(run(dir, 'scripts/test.js', '--scope', 'affected', '--dry').stdout, /node --test "test\/a\.test\.js"/);
  assert.match(run(dir, 'scripts/test.js', '--scope', 'affected').stdout, /^PASS affected/);
  fs.writeFileSync(path.join(dir, 'test', 'a.test.js'), "require('node:test')('a', () => { throw new Error('boom'); });\n");
  const red = run(dir, 'scripts/test.js', '--scope', 'affected');
  assert.strictEqual(red.status, 1);
  assert.match(red.stdout, /^FAIL affected/);
  assert.ok(red.stdout.split('\n').length <= 32);
});

test('prime: silent on resume and for workers; otherwise who you are, your next task, the goal path and the routine', () => {
  const { a } = setup();
  ws(a, 'add', 'p1', '--track', 'task', '--title', 'P1');
  const hook = (input, extra = {}) => spawnSync(process.execPath, [path.join(L, 'skills/prime/run.js')], { cwd: a, env: { ...env, ...extra }, input, encoding: 'utf-8' });
  assert.strictEqual(hook('{"source":"resume"}').stdout, '');
  assert.strictEqual(hook('{"source":"startup"}', { LIFECYCLE_ROLE: 'worker' }).stdout, '');
  const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-plain-'));
  assert.strictEqual(spawnSync(process.execPath, [path.join(L, 'skills/prime/run.js')], { cwd: plain, env, input: '{}', encoding: 'utf-8' }).stdout, '', 'silent outside lifecycle projects');
  const out = JSON.parse(hook('{"source":"startup"}').stdout);
  assert.match(out.systemMessage, /0 in progress, 0 waiting on O, 1 can start, 0 blocked, 0 in the inbox/);
  const ctxt = out.hookSpecificOutput.additionalContext;
  assert.match(ctxt, /You are test\. Board on master/);
  assert.match(ctxt, /Next for you: p1 \(task\) — P1\. `ws\.js take` claims it\./);
  assert.match(ctxt, new RegExp(`node "${L.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/scripts/ws.js"`));
  assert.match(ctxt, /Goal: \.project-brain\/goal\.md; read it before a trade-off or ADR\. Not filled/);
  assert.match(ctxt, /Owner decides: money or paid services/, 'default owner list without a goal file');
  assert.ok(!/Last session/.test(ctxt), 'no history');
  assert.ok(Buffer.byteLength(ctxt) < 3500, `digest ${Buffer.byteLength(ctxt)} bytes`);
  fs.mkdirSync(path.join(a, '.project-brain'), { recursive: true });
  fs.writeFileSync(path.join(a, '.project-brain/goal.md'), 'Purpose: a shop\nLifetime: years\nRuns on: web\nOwner decides: money\n');
  const filled = JSON.parse(hook('{}').stdout).hookSpecificOutput.additionalContext;
  assert.match(filled, /Goal: \.project-brain\/goal\.md; read it before a trade-off or ADR\.\nOwner decides: money\n/);
  git(a, 'checkout', '-q', '-b', 'p1');
  ws(a, 'start', 'p1');
  assert.match(JSON.parse(hook('{}').stdout).hookSpecificOutput.additionalContext, /You hold p1 \(task\) on p1: P1\. O's notes: `ws\.js notes p1`/);
});

test('setup installs the goal file, and the ADR format the adr skill points to exists', () => {
  const m = require(path.join(L, 'skills/setup/manifest.json'));
  assert.ok(m.project_files.some((f) => f.target === '.project-brain/goal.md'));
  const adr = fs.readFileSync(path.join(L, 'skills/adr/SKILL.md'), 'utf-8');
  assert.match(adr, /`record-decision` skill.s `policies\/adr\.md`/);
  assert.match(fs.readFileSync(path.join(L, 'skills/record-decision/policies/adr.md'), 'utf-8'), /Decided-by: agent \| O/);
});

test('export: writes user-level skills and advisors with absolute script paths', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-home-'));
  fs.mkdirSync(path.join(home, '.agents', 'skills', 'review'), { recursive: true });
  fs.writeFileSync(path.join(home, '.agents', 'skills', 'review', 'SKILL.md'), 'someone else');
  const r = run(__dirname, 'scripts/export.js', 'all', '--home', home);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stderr, /skip skill review/);
  assert.strictEqual(fs.readFileSync(path.join(home, '.agents', 'skills', 'review', 'SKILL.md'), 'utf-8'), 'someone else');
  const runSkill = fs.readFileSync(path.join(home, '.agents', 'skills', 'run', 'SKILL.md'), 'utf-8');
  assert.ok(!runSkill.includes('CLAUDE_PLUGIN_ROOT') && runSkill.includes(L));
  assert.match(fs.readFileSync(path.join(home, '.codex', 'agents', 'architect.toml'), 'utf-8'), /^name = "architect"$/m);
  assert.match(fs.readFileSync(path.join(home, '.cursor', 'agents', 'qa.md'), 'utf-8'), /readonly: false/);
  const before = fs.readFileSync(path.join(home, '.codex', 'AGENTS.md'), 'utf-8');
  run(__dirname, 'scripts/export.js', 'codex', '--home', home);
  assert.strictEqual(fs.readFileSync(path.join(home, '.codex', 'AGENTS.md'), 'utf-8'), before, 'rules block is replaced, not duplicated');
});

test('agents and skills stay small (they cost context every session)', () => {
  for (const f of fs.readdirSync(path.join(L, 'agents'))) {
    assert.ok(fs.readFileSync(path.join(L, 'agents', f), 'utf-8').split('\n').length <= 25, f);
  }
  for (const s of fs.readdirSync(path.join(L, 'skills'))) {
    const md = fs.readFileSync(path.join(L, 'skills', s, 'SKILL.md'), 'utf-8');
    const desc = /^description: (.*)$/m.exec(md)[1];
    assert.ok(desc.length <= 300, `${s} description ${desc.length} chars`);
  }
});

test('ws: a refused push (protected branch) fails with the server message, no retry loop', () => {
  const { dir, a } = setup();
  const hook = path.join(dir, 'remote.git', 'hooks', 'pre-receive');
  fs.writeFileSync(hook, '#!/bin/sh\necho "protected branch" >&2\nexit 1\n', { mode: 0o755 });
  const r = ws(a, 'add', 'p', '--track', 'patch', '--title', 'P');
  assert.notStrictEqual(r.status, 0);
  assert.match(r.stderr, /refused: .*protected branch/);
  assert.ok(!/kept changing/.test(r.stderr));
});

test('ws: never overwrites local edits in the default-branch checkout', () => {
  const { a } = setup();
  fs.appendFileSync(path.join(a, 'work-state.md'), 'my note\n');
  const r = ws(a, 'add', 'k', '--track', 'task', '--title', 'K');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stderr, /left behind/);
  assert.match(remoteFile(a, 'work-state.md'), /\*\*k\*\*/);
  assert.strictEqual(git(a, 'status', '--porcelain'), 'M work-state.md', 'only the user edit, nothing staged backwards');
  assert.match(fs.readFileSync(path.join(a, 'work-state.md'), 'utf-8'), /my note/);
  // an edit to a file the remote changed in between is protected too
  const { a: a2, b: b2 } = setup();
  fs.writeFileSync(path.join(b2, 'other.txt'), 'theirs\n');
  git(b2, 'add', 'other.txt');
  git(b2, 'commit', '-qm', 'other');
  git(b2, 'push', '-q', 'origin', 'master');
  fs.writeFileSync(path.join(a2, 'other.txt'), 'mine\n');
  assert.strictEqual(ws(a2, 'add', 'k2', '--track', 'task', '--title', 'K2').status, 0);
  assert.strictEqual(git(a2, 'status', '--porcelain'), '?? other.txt', 'local master left behind, untouched');
  const local = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-'));
  git(local, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(local, 'work-state.md'), '# WS\n');
  git(local, 'add', '.');
  git(local, 'commit', '-qm', 'i');
  fs.appendFileSync(path.join(local, 'work-state.md'), 'edit\n');
  const r2 = ws(local, 'add', 'k', '--track', 'task', '--title', 'K');
  assert.notStrictEqual(r2.status, 0);
  assert.match(r2.stderr, /uncommitted edits/);
});

test('ws: --no-worktree on the default branch is refused; worktree branches do not track master', () => {
  const { a } = setup();
  const r = ws(a, 'start', 'q', '--track', 'patch', '--title', 'Q', '--no-worktree');
  assert.notStrictEqual(r.status, 0);
  assert.match(r.stderr, /needs a mission branch/);
  assert.strictEqual(ws(a, 'start', 'w', '--track', 'patch', '--title', 'W').status, 0);
  assert.strictEqual(spawnSync('git', ['rev-parse', '--abbrev-ref', 'w@{upstream}'], { cwd: a }).status === 0, false);
});

test('ws: drop-lesson removes one processed lesson on the default branch', () => {
  const { a } = setup();
  ws(a, 'lesson', 'howto | one');
  ws(a, 'lesson', 'howto | two');
  const line = remoteFile(a, '.project-brain/inbox/lessons.md').split('\n').find((l) => l.endsWith('| howto | one'));
  assert.strictEqual(ws(a, 'drop-lesson', line).status, 0);
  const t = remoteFile(a, '.project-brain/inbox/lessons.md');
  assert.ok(!t.includes('| howto | one') && t.includes('| howto | two'));
  assert.notStrictEqual(ws(a, 'drop-lesson', 'nope').status, 0);
});

test('test.js: code changes with no mapped test run the full scope', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-'));
  git(dir, 'init', '-q', '-b', 'master');
  fs.writeFileSync(path.join(dir, 'package.json'), '{"scripts":{"test":"node -e 0"}}');
  fs.writeFileSync(path.join(dir, 'tool.js'), '1;\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'i');
  fs.writeFileSync(path.join(dir, 'tool.js'), '2;\n');
  const r = run(dir, 'scripts/test.js', '--scope', 'affected');
  assert.match(r.stderr, /running full/);
  assert.match(r.stdout, /^PASS affected/);
});

test('export: leaves agent files it did not write', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-home-'));
  fs.mkdirSync(path.join(home, '.codex', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(home, '.codex', 'agents', 'reviewer.toml'), 'mine');
  const r = run(__dirname, 'scripts/export.js', 'codex', '--home', home);
  assert.match(r.stderr, /skip .*reviewer\.toml/);
  assert.strictEqual(fs.readFileSync(path.join(home, '.codex', 'agents', 'reviewer.toml'), 'utf-8'), 'mine');
  run(__dirname, 'scripts/export.js', 'codex', '--home', home);
  assert.ok(fs.existsSync(path.join(home, '.codex', 'agents', 'qa.toml')), 'own files are rewritten');
});

test('prime: hook input that arrives late is still read (resume stays silent)', () => {
  const r = spawnSync('sh', ['-c', `(sleep 0.3; echo '{"source":"resume"}') | "${process.execPath}" "${path.join(L, 'skills/prime/run.js')}"`], { encoding: 'utf-8' });
  assert.strictEqual(r.stdout, '');
});

test('board 4.2: inbox drops, sizing, after/waits/before, drop; seen only on held items', () => {
  let t = board.apply('', 'inbox', { text: 'לבדוק ניקוד' });
  t = board.apply(t, 'inbox', { text: 'Fix: login fails on Safari!' });
  const drops = board.loadBoard(t).items.filter(Boolean);
  assert.match(drops[0].slug, /^drop-\d{10}$/);
  assert.strictEqual(drops[1].slug, 'fix-login-fails-on-safari');
  assert.strictEqual(board.blocker(board.loadBoard(t), drops[0]), 'inbox');
  assert.throws(() => board.apply(t, 'start', { slug: drops[1].slug, branch: 'b', by: 'x' }), /inbox drop/);
  t = board.apply(t, 'add', { slug: 'fix-login-fails-on-safari', track: 'patch' });
  t = board.apply(t, 'add', { slug: 'later', track: 'task', title: 'Later' });
  t = board.apply(t, 'set', { slug: 'later', after: 'fix-login-fails-on-safari', waits: 'credit, resets 2027-01-31' });
  assert.ok(!/seen:/.test(t), 'no seen stamp on a ready item');
  let b = board.loadBoard(t);
  assert.strictEqual(board.blocker(b, b.items.find((i) => i && i.slug === 'later')), 'after fix-login-fails-on-safari');
  t = board.apply(t, 'set', { slug: 'later', after: '' });
  b = board.loadBoard(t);
  assert.strictEqual(board.blocker(b, b.items.find((i) => i && i.slug === 'later')), 'waits: credit, resets 2027-01-31');
  t = board.apply(t, 'set', { slug: 'later', waits: '', before: drops[0].slug });
  assert.deepStrictEqual(board.loadBoard(t).items.filter(Boolean).map((i) => i.slug), ['later', drops[0].slug, 'fix-login-fails-on-safari']);
  t = board.apply(t, 'drop', { slug: drops[0].slug });
  t = board.apply(t, 'start', { slug: 'later', branch: 'later', by: 'a' });
  assert.match(t, /\*\*later\*\* \(task\) — Later \| branch: later \| by: a \| since: [\d:TZ-]+ \| seen: [\d:TZ-]+/);
  assert.throws(() => board.apply(t, 'drop', { slug: 'later' }), /held/);
});

test('ws take: first item that can start, blocked items skipped, exit 3 with the reason; silent claims are taken over', () => {
  const { a, b } = setup();
  ws(a, 'add', 'one', '--track', 'patch', '--title', 'One');
  ws(a, 'add', 'two', '--track', 'patch', '--title', 'Two');
  ws(a, 'set', 'two', '--after', 'one');
  ws(a, 'add', 'three', '--track', 'patch', '--title', 'Three');
  ws(a, 'set', 'three', '--waits', 'credit');
  let r = ws(a, 'take');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /claimed one/);
  r = ws(b, 'take');
  assert.strictEqual(r.status, 3);
  assert.match(r.stdout, /nothing to start \(two: after one; three: waits: credit\)/);
  fs.mkdirSync(path.join(b, '.ai-workspace'));
  fs.writeFileSync(path.join(b, '.ai-workspace', 'lifecycle.json'), '{"leaseHours": -1}');
  r = ws(b, 'take');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /taking over one/);
  assert.match(remoteFile(a, 'work-state.md'), /\*\*one\*\* \(patch\) — One \| branch: one \| by: test/);
});

test('ws inbox, note and migrate write the default branch only', () => {
  const { a } = setup();
  fs.writeFileSync(path.join(a, 'work-state.md'), '# Work State — kv\n\n## Current Focus\nold prose\n\n## Backlog\n<!-- lifecycle:backlog-begin -->\n- [ ] **idea** Shared phrase library\n<!-- lifecycle:backlog-end -->\n\n## Board\n\n<!-- lifecycle:board-begin -->\n- [ ] **x** (task) — X\n<!-- lifecycle:board-end -->\n');
  git(a, 'commit', '-qam', 'legacy');
  git(a, 'push', '-q', 'origin', 'master');
  assert.strictEqual(ws(a, 'migrate').status, 0);
  const wsText = remoteFile(a, 'work-state.md');
  assert.ok(!/old prose/.test(wsText));
  assert.match(wsText, /^# Work State — kv\n/);
  assert.match(wsText, /- \[ \] \*\*x\*\* \(task\) — X\n- \[\.\] \*\*idea-shared-phrase-library\*\* — idea Shared phrase library\n/);
  assert.match(remoteFile(a, '.project-brain/archive/work-state-legacy.md'), /old prose/);
  assert.match(remoteFile(a, 'CLAUDE.md'), /lifecycle:routine-begin[\s\S]*lc\.js prime/);
  assert.match(remoteFile(a, '.ai-workspace/lc.js'), /lifecycle launcher/);
  assert.match(ws(a, 'migrate').stdout, /nothing to change/);
  ws(a, 'inbox', 'C03: the door peeks');
  assert.strictEqual(ws(a, 'note', 'x', 'feedback: too fast').status, 0);
  assert.match(remoteFile(a, '.project-brain/items/x.md'), /^# x\n\nO's feedback[^\n]*\n\n---\n\d{4}-\d\d-\d\d \| feedback: too fast$/);
  assert.match(ws(a, 'notes', 'x').stdout, /Notes for x[\s\S]*feedback: too fast/);
  assert.notStrictEqual(ws(a, 'note', 'nope', 'z').status, 0);
  assert.strictEqual(git(a, 'status', '--porcelain'), '');
});

test('guard: no commits on the default branch; Stop holds once for unclaimed or stale branches', () => {
  const { a } = setup();
  const guard = (ev) => spawnSync(process.execPath, [path.join(L, 'hooks/guard.js')], { cwd: a, env, input: JSON.stringify({ cwd: a, ...ev }), encoding: 'utf-8' });
  const pre = (command) => guard({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } }).stdout;
  assert.strictEqual(pre('git commit -m x'), '', 'no board yet: silent');
  ws(a, 'add', 'k', '--track', 'patch', '--title', 'K');
  git(a, 'pull', '-q', '--ff-only');
  assert.match(pre('git commit -qm x'), /"permissionDecision":"deny"/);
  assert.match(pre('git push'), /deny/);
  assert.strictEqual(pre('git status'), '');
  assert.strictEqual(pre('grep -n "git push origin master" README.md'), '', 'text in another command');
  assert.match(pre('git push origin HEAD'), /deny/);
  git(a, 'worktree', 'add', '-q', '-b', 'wtb', path.join(a, '..', 'wt'));
  assert.strictEqual(pre('cd ../wt && git commit -qm x'), '', 'commit in a worktree from a master cwd');
  assert.strictEqual(pre('git -C ../wt commit -qm x'), '');
  assert.strictEqual(pre('git push -u origin master-fix'), '');
  for (const cmd of ['git -c user.name=x commit -m y', 'git --no-pager commit -m y', 'GIT_AUTHOR_NAME=x git commit -m y', 'command git commit -m y']) assert.match(pre(cmd), /deny/, cmd);
  assert.strictEqual(pre('(cd ../wt && git commit -m y)'), '', 'subshell into a worktree');
  const stop = (extra = {}) => guard({ hook_event_name: 'Stop', ...extra }).stdout;
  fs.appendFileSync(path.join(a, 'work-state.md'), 'x\n');
  assert.match(stop(), /"decision":"block".*changed on master/);
  assert.strictEqual(stop({ stop_hook_active: true }), '');
  fs.mkdirSync(path.join(a, '.ai-workspace', 'plugins'), { recursive: true });
  fs.writeFileSync(path.join(a, '.ai-workspace', 'plugins', 'lifecycle.md'), 'v');
  git(a, 'add', '.ai-workspace');
  git(a, 'checkout', '-q', 'work-state.md');
  assert.strictEqual(stop(), '', 'install bookkeeping is not work');
  git(a, 'reset', '-q');
  fs.rmSync(path.join(a, '.ai-workspace'), { recursive: true });
  git(a, 'checkout', '-q', 'work-state.md');
  git(a, 'checkout', '-q', '-b', 'k');
  assert.strictEqual(pre('git commit -qm x'), '');
  assert.match(pre('git push origin master'), /deny/);
  fs.writeFileSync(path.join(a, 'k.txt'), 'k');
  git(a, 'add', 'k.txt');
  git(a, 'commit', '-qm', 'k');
  assert.match(stop(), /no board item/);
  ws(a, 'start', 'k');
  assert.strictEqual(stop(), '', 'fresh seen: quiet');
  fs.mkdirSync(path.join(a, '.ai-workspace'));
  fs.writeFileSync(path.join(a, '.ai-workspace', 'lifecycle.json'), '{"nudgeMinutes": -100000}');
  assert.match(stop(), /older than your last commit.*ws\.js\\" next k/);
  ws(a, 'done', 'k');
  assert.strictEqual(stop(), '', 'finished branch: quiet');
  fs.writeFileSync(path.join(a, 'k2.txt'), 'k');
  git(a, 'add', 'k2.txt');
  execFileSync('git', ['commit', '-qm', 'later'], { cwd: a, env: { ...env, GIT_COMMITTER_DATE: '2030-01-01T00:00:00Z' } });
  assert.match(stop(), /no board item/, 'new work on a finished branch is visible again');
});

test('ship: merges the default branch in and runs tests before pushing; a conflict stops it', () => {
  const { a, b } = setup();
  fs.mkdirSync(path.join(a, '.ai-workspace'));
  fs.writeFileSync(path.join(a, '.ai-workspace', 'lifecycle.json'), `{"tests": {"full": "node -e \\"process.exit(require('fs').existsSync('red') ? 1 : 0)\\""}}`);
  fs.writeFileSync(path.join(a, 'f.txt'), 'base\n');
  git(a, 'add', '.');
  git(a, 'commit', '-qm', 'cfg');
  git(a, 'push', '-q', 'origin', 'master');
  git(a, 'checkout', '-q', '-b', 's');
  fs.writeFileSync(path.join(a, 'g.js'), 'g\n');
  git(a, 'add', '.');
  git(a, 'commit', '-qm', 'g');
  git(b, 'pull', '-q');
  fs.writeFileSync(path.join(b, 'h.js'), 'h\n');
  git(b, 'add', '.');
  git(b, 'commit', '-qm', 'h');
  git(b, 'push', '-q', 'origin', 'master');
  let r = run(a, 'scripts/ship.js', '--slug', 's', '--title', 'S');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /merged master into s[\s\S]*PASS full[\s\S]*open the PR yourself/);
  assert.ok(fs.existsSync(path.join(a, 'h.js')), 'master came in');
  fs.writeFileSync(path.join(b, 'g.js'), 'other\n');
  git(b, 'add', '.');
  git(b, 'commit', '-qm', 'conflict');
  git(b, 'push', '-q', 'origin', 'master');
  r = run(a, 'scripts/ship.js', '--slug', 's', '--title', 'S');
  assert.notStrictEqual(r.status, 0);
  assert.match(r.stderr, /conflicts with master in: g\.js/);
  assert.strictEqual(git(a, 'status', '--porcelain'), '', 'merge aborted');
  git(a, 'merge', '-q', '-X', 'ours', '--no-edit', 'origin/master');
  fs.writeFileSync(path.join(a, 'red'), '');
  git(a, 'add', 'red');
  git(a, 'commit', '-qm', 'red');
  r = run(a, 'scripts/ship.js', '--slug', 's', '--title', 'S');
  assert.match(r.stderr, /tests red on s/);
});

test('routine: block in CLAUDE.md or AGENTS.md, once; launcher runs the plugin scripts', () => {
  const routine = require(path.join(L, 'lib', 'routine.js'));
  assert.strictEqual(routine.target((f) => f === 'AGENTS.md'), 'AGENTS.md');
  assert.strictEqual(routine.target(() => false), 'CLAUDE.md');
  const once = routine.withBlock('# Agents\r\n');
  assert.strictEqual(routine.withBlock(once), once);
  assert.match(once, /^# Agents\r\n\r\n<!-- lifecycle:routine-begin -->\r\n/);
  const { a } = setup();
  const lc = spawnSync(process.execPath, [path.join(L, 'skills/setup/templates/project/.ai-workspace/lc.js'), 'ws', 'add', 'q', '--track', 'spike', '--title', 'Q'], { cwd: a, env: { ...env, LIFECYCLE_HOME: L }, encoding: 'utf-8' });
  assert.strictEqual(lc.status, 0, lc.stderr);
  assert.match(remoteFile(a, 'work-state.md'), /\*\*q\*\* \(spike\)/);
});

test('github: prForBranch reads the newest PR for a branch through gh', { skip: process.platform === 'win32' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-gh-'));
  fs.writeFileSync(path.join(dir, 'gh'), '#!/bin/sh\necho "$@" > "$(dirname "$0")/args"\necho \'[{"number":66,"html_url":"https://github.com/o/r/pull/66","merged_at":"2027-01-01T20:05:49Z","created_at":"2027-01-01T16:01:00Z","state":"closed"}]\'\n', { mode: 0o755 });
  const gh = require(path.join(L, 'lib', 'github.js'));
  const repo = path.join(dir, 'repo');
  git(dir, 'init', '-q', 'repo');
  git(repo, 'remote', 'add', 'origin', 'https://github.com/o/r.git');
  const old = process.env.PATH;
  process.env.PATH = `${dir}:${old}`;
  try {
    assert.deepStrictEqual(gh.prForBranch({ cwd: repo, remote: 'origin' }, 'fix/tap'), { number: 66, url: 'https://github.com/o/r/pull/66', merged: true, open: false, created: '2027-01-01T16:01:00Z' });
    assert.match(fs.readFileSync(path.join(dir, 'args'), 'utf-8'), /head=o:fix%2Ftap/);
  } finally {
    process.env.PATH = old;
  }
});

test('board 4.2: stamps are UTC; a takeover fails when the claim moved; unknown after fails; Done keeps the branch', () => {
  assert.strictEqual(board.stamp('2027-01-02T10:00'), Date.UTC(2027, 0, 2, 10), 'pre-Z stamp read as UTC');
  assert.strictEqual(board.stamp('2027-01-02T10:00Z'), Date.UTC(2027, 0, 2, 10));
  assert.strictEqual(board.stamp(''), 0);
  assert.match(board.now(), /^\d{4}-\d\d-\d\dT\d\d:\d\dZ$/);
  let t = board.apply('', 'start', { slug: 's', track: 'task', title: 'S', branch: 's', by: 'a', seen: 'T1' });
  assert.throws(() => board.apply(t, 'start', { slug: 's', branch: 's', by: 'b', takeover: true, expect: 'T0' }), /became active/);
  assert.doesNotThrow(() => board.apply(t, 'start', { slug: 's', branch: 's', by: 'b', takeover: true, expect: 'T1' }));
  assert.throws(() => board.apply(t, 'set', { slug: 's', after: 'typo' }), /neither on the board nor done/);
  t = board.apply(t, 'done', { slug: 's', date: '2027-01-02' });
  assert.match(t, /- \[x\] \*\*s\*\* \(task\) — S \| branch: s \| done: 2027-01-02/);
  assert.deepStrictEqual(board.legacyOpen('<!-- lifecycle:ready-begin -->\n(no tasks yet)\n- (none)\n<!-- lifecycle:ready-end -->\n<!-- lifecycle:features-begin -->\n| (no features yet) | ⬜ |\n<!-- lifecycle:features-end -->\n'), []);
  assert.deepStrictEqual(board.legacyOpen('<!-- lifecycle:ready-begin -->\n- firebase: later\n<!-- lifecycle:ready-end -->\n<!-- lifecycle:features-begin -->\n| Feature | a |\n|---|---|\n| **auth** - Auth | ✅ |\n| **pay** - Pay | ⬜ |\n<!-- lifecycle:features-end -->\n'), ['firebase: later', 'feature pay - Pay (open in the old Features table)']);
});

test('checkpoint: pushes the branch, refreshes a stale note of an active item, never changes marks or adds items; recent skips board commits', () => {
  const { a } = setup();
  ws(a, 'add', 'tap', '--track', 'task', '--title', 'Tap');
  git(a, 'pull', '-q', '--ff-only');
  git(a, 'checkout', '-q', '-b', 'feat/tap');
  fs.writeFileSync(path.join(a, 't.js'), 't');
  git(a, 'add', 't.js');
  git(a, 'commit', '-qm', 'tap fix half done');
  let r = ws(a, 'checkpoint');
  assert.match(r.stdout, /feat\/tap pushed; no board item/);
  assert.strictEqual(git(a, 'rev-parse', 'HEAD'), git(a, 'rev-parse', 'origin/feat/tap'));
  assert.ok(!/feat\/tap/.test(remoteFile(a, 'work-state.md')), 'no item created');
  ws(a, 'start', 'tap');
  ws(a, 'next', 'tap', 'write the test');
  fs.writeFileSync(path.join(a, 'u.js'), 'u');
  ws(a, 'checkpoint');
  assert.match(remoteFile(a, 'work-state.md'), new RegExp(`next: write the test; 1 uncommitted file\\(s\\) on ${os.hostname()} \\[auto\\]`));
  fs.rmSync(path.join(a, 'u.js'));
  execFileSync('git', ['commit', '-q', '--allow-empty', '-m', 'second step'], { cwd: a, env: { ...env, GIT_COMMITTER_DATE: new Date(Date.now() + 36e5).toISOString() } });
  r = ws(a, 'checkpoint');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(remoteFile(a, 'work-state.md'), /next: resume from "second step" \(pushed\) \[auto\]/);
  ws(a, 'wait', 'tap', 'which colour?');
  execFileSync('git', ['commit', '-q', '--allow-empty', '-m', 'wip'], { cwd: a, env: { ...env, GIT_COMMITTER_DATE: new Date(Date.now() + 72e5).toISOString() } });
  assert.match(ws(a, 'checkpoint').stdout, /waiting on O, board left as is/);
  assert.match(remoteFile(a, 'work-state.md'), /\[\?\] \*\*tap\*\* .*next: O: which colour\?/);
  git(a, 'checkout', '-q', 'master');
  assert.match(ws(a, 'checkpoint').stdout, /not on a work branch/);
  const rec = ws(a, 'recent', '3').stdout;
  assert.match(rec, /init/);
  assert.ok(!/board: /.test(rec), 'board bookkeeping is not history');
  const gh = require(path.join(L, 'lib', 'github.js'));
  assert.strictEqual(gh.verdict([]), 'none');
  assert.strictEqual(gh.verdict([{ status: 'in_progress' }, { status: 'completed', conclusion: 'success' }]), 'pending');
  assert.strictEqual(gh.verdict([{ status: 'completed', conclusion: 'success' }, { status: 'completed', conclusion: 'skipped' }]), 'green');
  assert.strictEqual(gh.verdict([{ status: 'completed', conclusion: 'failure' }]), 'red');
});

test('guard: SessionEnd starts a checkpoint in the background; PreCompact keeps the item in the summary', () => {
  const { a } = setup();
  ws(a, 'add', 'w', '--track', 'task', '--title', 'W');
  git(a, 'pull', '-q', '--ff-only');
  git(a, 'checkout', '-q', '-b', 'w');
  ws(a, 'start', 'w');
  fs.writeFileSync(path.join(a, 'w.js'), 'w');
  git(a, 'add', 'w.js');
  execFileSync('git', ['commit', '-qm', 'w work'], { cwd: a, env: { ...env, GIT_COMMITTER_DATE: new Date(Date.now() + 36e5).toISOString() } }); // an hour after the claim
  const guard = (ev) => spawnSync(process.execPath, [path.join(L, 'hooks/guard.js')], { cwd: a, env, input: JSON.stringify({ cwd: a, ...ev }), encoding: 'utf-8' });
  assert.match(guard({ hook_event_name: 'PreCompact' }).stdout, /board item w .*ws\.js" notes w/);
  const t0 = Date.now();
  assert.strictEqual(guard({ hook_event_name: 'SessionEnd', reason: 'clear' }).status, 0);
  assert.ok(Date.now() - t0 < 1500, 'returns within the SessionEnd budget');
  for (let i = 0; i < 50 && !/resume from "w work"/.test(remoteFile(a, 'work-state.md')); i++) spawnSync('sleep', ['0.2']);
  assert.match(remoteFile(a, 'work-state.md'), /next: resume from "w work" \(pushed\) \[auto\]/);
});
