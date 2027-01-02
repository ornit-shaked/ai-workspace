'use strict';
/** Minimal GitHub access through the `gh` CLI (REST only). Every call returns null when gh is missing or fails. */
const { execFileSync } = require('child_process');
const { tryGit } = require('./git');

function repoOf(c) {
  if (!c.remote) return null;
  const url = tryGit(['remote', 'get-url', c.remote], { cwd: c.cwd }) || '';
  const m = /github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/.exec(url);
  return m ? { owner: m[1], repo: m[2] } : null;
}

function gh(args, input) {
  try {
    return execFileSync('gh', args, { encoding: 'utf-8', input, stdio: ['pipe', 'pipe', 'pipe'], timeout: 30000 }).trim();
  } catch {
    return null;
  }
}

function api(path, fields = {}, method) {
  const args = ['api', path];
  if (method) args.push('-X', method);
  for (const [k, v] of Object.entries(fields)) {
    if (k === 'body') args.push('-F', 'body=@-');
    else args.push(typeof v === 'boolean' ? '-F' : '-f', `${k}=${v}`);
  }
  const out = gh(args, fields.body);
  try {
    return out ? JSON.parse(out) : null;
  } catch {
    return null;
  }
}

/** PR number from a board `pr:` value such as `#12` or a PR URL. */
function prNumber(ref) {
  const m = /(?:#|\/pull\/)(\d+)/.exec(ref || '');
  return m ? Number(m[1]) : null;
}

function prMerged(c, ref) {
  const r = repoOf(c);
  const n = prNumber(ref);
  if (!r || !n) return null;
  const pr = api(`repos/${r.owner}/${r.repo}/pulls/${n}`);
  return pr ? Boolean(pr.merged_at) : null;
}

/** Newest PR whose head is `branch`: { number, url, merged, open, created } or null (none, or gh unavailable). */
function prForBranch(c, branch) {
  const r = repoOf(c);
  if (!r || !branch) return null;
  const prs = api(`repos/${r.owner}/${r.repo}/pulls?state=all&per_page=5&head=${r.owner}:${encodeURIComponent(branch)}`);
  const pr = Array.isArray(prs) && prs[0];
  return pr ? { number: pr.number, url: pr.html_url, merged: Boolean(pr.merged_at), open: pr.state === 'open', created: pr.created_at } : null;
}

/** The last `n` PRs merged into `base`: [{ number, title, merged, branch }] or null (gh unavailable). */
function recentMerged(c, base, n = 10) {
  const r = repoOf(c);
  if (!r) return null;
  const prs = api(`repos/${r.owner}/${r.repo}/pulls?state=closed&base=${encodeURIComponent(base)}&sort=updated&direction=desc&per_page=50`);
  if (!Array.isArray(prs)) return null;
  return prs.filter((p) => p.merged_at).sort((a, b) => b.merged_at.localeCompare(a.merged_at)).slice(0, n)
    .map((p) => ({ number: p.number, title: p.title, merged: p.merged_at.slice(0, 10), branch: p.head && p.head.ref }));
}

/** The repo's own GitHub Actions runs for a commit (what `.github/workflows` defines): [{ name, status, conclusion, url }] or null. */
function workflowRuns(c, sha) {
  const r = repoOf(c);
  const res = r && api(`repos/${r.owner}/${r.repo}/actions/runs?head_sha=${sha}&per_page=50`);
  return res && Array.isArray(res.workflow_runs) ? res.workflow_runs.map((x) => ({ name: x.name, status: x.status, conclusion: x.conclusion, url: x.html_url })) : null;
}

/** 'pending' | 'green' | 'red' | 'none' for a list of runs. */
function verdict(runs) {
  if (!runs || !runs.length) return 'none';
  if (runs.some((x) => x.status !== 'completed')) return 'pending';
  return runs.every((x) => ['success', 'neutral', 'skipped'].includes(x.conclusion)) ? 'green' : 'red';
}

module.exports = { repoOf, api, prNumber, prMerged, prForBranch, recentMerged, workflowRuns, verdict };
