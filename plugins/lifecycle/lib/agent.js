'use strict';
/** Which agent tool runs this process: --by, LIFECYCLE_AGENT, then each tool's own env vars. */
function agentName(by) {
  if (by) return by;
  const e = process.env;
  if (e.LIFECYCLE_AGENT) return e.LIFECYCLE_AGENT;
  if (e.CLAUDECODE || e.CLAUDE_CODE_ENTRYPOINT) return 'claude';
  if (Object.keys(e).some((k) => k.startsWith('CODEX_') && k !== 'CODEX_HOME')) return 'codex'; // CODEX_HOME is user config, set outside Codex too
  if (e.CURSOR_AGENT || e.CURSOR_TRACE_ID) return 'cursor';
  if (Object.keys(e).some((k) => k.startsWith('DEVIN'))) return 'devin';
  return 'agent';
}

module.exports = { agentName };
