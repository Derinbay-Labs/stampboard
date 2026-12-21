// Active Claude Code sessions and their subagents, on this machine and (opt-in) on other machines over ssh.
// Reads only the small status files Claude Code keeps for each session (`~/.claude/sessions/<pid>.json`) and
// each subagent's `<id>.meta.json`, plus the branch and `origin` remote of the session's folder (`git -C`), never
// a transcript, a prompt or an environment. The format is not a documented interface, so anything unexpected is
// skipped and the panel hides the section.

import { readdir, readFile, stat } from 'node:fs/promises';
import { execFile, spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const SUBAGENT_MAX_AGE_MS = 6 * 60 * 60 * 1000; // an unfinished subagent idle this long is treated as gone
const REMOTE_EVERY_MS = 30000;
const SSH_TIMEOUT_MS = 15000;
const MAX_OUTPUT = 1_000_000;
const PROCESS_NAMES = new Set(['claude', 'node']); // the native binary, or Node for an npm install

// Runs on the remote machine through `ssh <host> sh -s`. POSIX sh with BSD- and GNU-compatible tools only;
// on Windows (Git Bash) MSYS ps has no -o and the pids are Windows pids, so tasklist names the process.
// A pid is live only if its process is still claude/node, so a reused pid does not show a ghost session.
// A plain template literal: `\${` keeps a shell `${`, and every sed backslash is doubled.
const PROBE = `
d="\${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
for f in "$d"/sessions/*.json; do
  [ -f "$f" ] || continue
  p=$(basename "$f" .json)
  case "$p" in ''|*[!0-9]*) continue ;; esac
  c=$(ps -o comm= -p "$p" 2>/dev/null) ||
    c=$(tasklist //FI "PID eq $p" //FO CSV //NH 2>/dev/null | sed -n 's/^"\\([^"]*\\)",.*/\\1/p' | head -n 1)
  c=\${c##*/}
  c=\${c%.exe}
  case "$c" in claude|node) ;; *) continue ;; esac
  echo "==S"
  cat "$f"
  echo
  w=$(sed -n 's/.*"cwd" *: *"\\([^"]*\\)".*/\\1/p' "$f" | head -n 1 | tr -s '\\\\' '/')
  if [ -n "$w" ] && [ -d "$w" ]; then
    b=$(git -C "$w" rev-parse --abbrev-ref HEAD 2>/dev/null)
    u=$(git -C "$w" config --get remote.origin.url 2>/dev/null)
    echo "==G \${b:--} \${u:--}"
  fi
  sid=$(sed -n 's/.*"sessionId" *: *"\\([0-9A-Za-z-]*\\)".*/\\1/p' "$f" | head -n 1)
  [ -n "$sid" ] || continue
  for m in "$d"/projects/*/"$sid"/subagents/*.meta.json; do
    [ -f "$m" ] || continue
    grep -q '"finished" *: *true' "$m" && continue
    t="\${m%.meta.json}.jsonl"
    mt=$(stat -c %Y "$t" 2>/dev/null || stat -f %m "$t" 2>/dev/null || echo 0)
    echo "==A $sid $mt"
    cat "$m"
    echo
  done
done
`;

const str = (v, max = 120) => (typeof v === 'string' && v ? v.slice(0, max) : null);
function iso(v) {
  const n = typeof v === 'number' ? v : /^\d{10,}$/.test(String(v)) ? Number(v) : Date.parse(v);
  return Number.isFinite(n) && n > 0 ? new Date(n).toISOString() : null;
}
// The last two folders are enough to recognise a project; the full path would mostly repeat the home folder.
const cwdTail = (cwd) => (typeof cwd === 'string' ? cwd.split(/[\\/]+/).filter(Boolean).slice(-2).join('/') : null);

// ---------- Which issue a session works on ----------
// Sources, most reliable first: the branch name (`feat/709-device-shots`, `709-device-shots`), then a worktree folder
// (`worktrees/netpano-709`), then (in attachIssues) the latest `Status: running` comment on an open issue of the repo.

// "git@github.com:owner/repo.git", "https://github.com/owner/repo" -> "owner/repo"
export function repoOfRemote(url) {
  const m = typeof url === 'string' && url.trim().match(/github\.com[:/]+([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i);
  return m ? `${m[1]}/${m[2]}` : null;
}

const BRANCH_ISSUE = /^(?:(?:feat|feature|fix|bugfix|hotfix|chore|docs|refactor|test|tests|ci|perf|build|style|issue)\/)?(?:issue-)?(\d{1,7})(?:[-_/]|$)/i;

export function issueOfGit(cwd, branch) {
  const b = typeof branch === 'string' && branch !== 'HEAD' ? branch.match(BRANCH_ISSUE) : null;
  if (b) return Number(b[1]);
  const parts = typeof cwd === 'string' ? cwd.split(/[\\/]+/).filter(Boolean) : [];
  const w = parts.length >= 2 && parts[parts.length - 2].toLowerCase() === 'worktrees' ? parts[parts.length - 1].match(/-(\d{1,7})$/) : null;
  return w ? Number(w[1]) : null;
}

// sessions: from the watcher; issues: the open issues the server lists, each with `agentStatus` (the status word of
// its latest `Status:` comment by a member or collaborator). Gives each session and subagent `issue`:
// { repo, number, title, url } or null. A session with no issue from git takes the repo's one issue whose agent status
// is running, when it is the repo's only such session (a lead runs from the repo root on the default branch). A subagent
// takes an open issue its description names as `#N` in the session's repo, else the session's issue.
export function attachIssues(sessions, issues) {
  const open = new Map();
  const running = new Map();
  for (const i of Array.isArray(issues) ? issues : []) {
    if (!i || typeof i.repo !== 'string') continue;
    const repo = i.repo.toLowerCase();
    open.set(`${repo}#${i.number}`, i);
    if (i.agentStatus === 'running') running.set(repo, [...(running.get(repo) || []), i]);
  }
  const ref = (repo, number) => {
    const i = open.get(`${repo.toLowerCase()}#${number}`);
    return i ? { repo: i.repo, number, title: i.title || null, url: i.url } : { repo, number, title: null, url: `https://github.com/${repo}/issues/${number}` };
  };
  const loose = new Map(); // repo -> sessions with no issue from git
  for (const s of sessions) if (s.repo && !s.issueNumber) loose.set(s.repo.toLowerCase(), [...(loose.get(s.repo.toLowerCase()) || []), s]);
  return sessions.map(({ repo, issueNumber, ...s }) => {
    let issue = repo && issueNumber ? ref(repo, issueNumber) : null;
    const key = repo ? repo.toLowerCase() : null;
    if (!issue && key && loose.get(key)?.length === 1 && running.get(key)?.length === 1) issue = ref(repo, running.get(key)[0].number);
    const subagents = (s.subagents || []).map((a) => {
      const own = key && String(a.description || '').match(/#(\d{1,7})\b/);
      return { ...a, issue: own && open.has(`${key}#${own[1]}`) ? ref(repo, Number(own[1])) : issue };
    });
    return { ...s, issue, subagents };
  });
}

// Only these fields leave the server; the session id, socket paths and anything else stay behind. repo and
// issueNumber are read by attachIssues, which replaces them with `issue`.
function toSession(host, s, subs, git = {}) {
  const repo = repoOfRemote(git.remote);
  const number = repo ? issueOfGit(s.cwd, git.branch) : null;
  return {
    host,
    name: str(s.name) || cwdTail(s.cwd) || 'claude',
    agent: str(s.agent, 60),
    status: s.status === 'shell' ? 'busy' : str(s.status, 30) || 'unknown', // "shell": running a command
    cwd: cwdTail(s.cwd),
    startedAt: iso(s.startedAt),
    updatedAt: iso(s.statusUpdatedAt ?? s.updatedAt),
    repo,
    issueNumber: number,
    subagents: subs
      .filter((a) => a.meta.finished !== true && a.mtimeMs && Date.now() - a.mtimeMs < SUBAGENT_MAX_AGE_MS)
      .map((a) => ({
        type: str(a.meta.agentType, 60) || 'agent',
        description: str(a.meta.description),
        model: str(a.meta.model, 40),
        background: a.meta.requestShape === 'background',
        updatedAt: iso(a.mtimeMs),
      }))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))),
  };
}

const parseJson = (text) => {
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
};

// ---------- This machine ----------

const configDir = () => process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');

const run = (cmd, args) => new Promise((resolve) => {
  execFile(cmd, args, { windowsHide: true, timeout: 10000, maxBuffer: 4 * MAX_OUTPUT }, (err, stdout) => resolve(err ? '' : String(stdout)));
});

// cwd -> { at, branch, remote }: a session's folder rarely changes branch, so git runs at most every 30 s per folder
const gitCache = new Map();
async function localGit(cwd) {
  if (typeof cwd !== 'string' || !cwd) return {};
  const hit = gitCache.get(cwd);
  if (hit && Date.now() - hit.at < REMOTE_EVERY_MS) return hit;
  const [branch, remote] = await Promise.all([
    run('git', ['-C', cwd, 'rev-parse', '--abbrev-ref', 'HEAD']),
    run('git', ['-C', cwd, 'config', '--get', 'remote.origin.url']),
  ]);
  const v = { at: Date.now(), branch: branch.trim() || null, remote: remote.trim() || null };
  gitCache.set(cwd, v);
  return v;
}

// pid -> process name without folder or .exe, for every process of this machine
async function processNames() {
  const names = new Map();
  if (process.platform === 'win32') {
    for (const line of (await run('tasklist', ['/FO', 'CSV', '/NH'])).split(/\r?\n/)) {
      const m = line.match(/^"([^"]+)","(\d+)"/);
      if (m) names.set(m[2], m[1].replace(/\.exe$/i, '').toLowerCase());
    }
  } else {
    for (const line of (await run('ps', ['-A', '-o', 'pid=,comm='])).split('\n')) {
      const m = line.trim().match(/^(\d+)\s+(.+)$/);
      if (m) names.set(m[1], m[2].split('/').pop().toLowerCase());
    }
  }
  return names;
}

const projectDirOf = new Map(); // session id -> its project folder, which never changes

async function localSubagents(dir, sid) {
  let base = projectDirOf.get(sid);
  if (!base) {
    const projects = await readdir(path.join(dir, 'projects')).catch(() => []);
    for (const p of projects) {
      const candidate = path.join(dir, 'projects', p, sid);
      if (await stat(candidate).then((s) => s.isDirectory(), () => false)) {
        base = candidate;
        projectDirOf.set(sid, base);
        break;
      }
    }
  }
  if (!base) return [];
  const subDir = path.join(base, 'subagents');
  const files = (await readdir(subDir).catch(() => [])).filter((f) => f.endsWith('.meta.json'));
  const out = [];
  for (const f of files) {
    const meta = parseJson(await readFile(path.join(subDir, f), 'utf8').catch(() => ''));
    if (!meta || meta.finished === true) continue;
    const mtimeMs = await stat(path.join(subDir, f.replace(/\.meta\.json$/, '.jsonl'))).then((s) => s.mtimeMs, () => 0);
    out.push({ meta, mtimeMs });
  }
  return out;
}

async function localSessions(host) {
  const dir = configDir();
  const files = (await readdir(path.join(dir, 'sessions')).catch(() => null))?.filter((f) => /^\d+\.json$/.test(f));
  if (!files) return null; // Claude Code is not used here
  if (!files.length) return [];
  const names = await processNames();
  const sessions = [];
  for (const f of files) {
    const pid = f.slice(0, -5);
    if (!PROCESS_NAMES.has(names.get(pid))) continue;
    const s = parseJson(await readFile(path.join(dir, 'sessions', f), 'utf8').catch(() => ''));
    if (!s) continue;
    const subs = typeof s.sessionId === 'string' && /^[\w-]+$/.test(s.sessionId) ? await localSubagents(dir, s.sessionId) : [];
    sessions.push(toSession(host, s, subs, await localGit(s.cwd)));
  }
  return sessions;
}

// ---------- Other machines over ssh ----------

function sshProbe(target) {
  return new Promise((resolve, reject) => {
    const child = spawn('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', '--', target, 'sh', '-s'], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    let out = '';
    const timer = setTimeout(() => child.kill(), SSH_TIMEOUT_MS);
    child.stdout.on('data', (b) => {
      out += b;
      if (out.length > MAX_OUTPUT) child.kill();
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(out);
      else reject(new Error(`ssh exited with ${code}`));
    });
    child.stdin.on('error', () => {});
    child.stdin.end(PROBE);
  });
}

// Output: "==S" + a session file, then "==G <branch> <origin url>" (each "-" when unknown) when its folder exists,
// then "==A <session id> <mtime seconds>" + a subagent meta file per live subagent.
export function parseProbe(host, text) {
  const sessions = [];
  let current = null;
  for (const block of text.split(/^==/m).slice(1)) {
    const nl = block.indexOf('\n');
    const head = (nl < 0 ? block : block.slice(0, nl)).trim().split(/\s+/);
    if (head[0] === 'G') {
      if (current) current.git = { branch: head[1] && head[1] !== '-' ? head[1] : null, remote: head[2] && head[2] !== '-' ? head[2] : null };
      continue;
    }
    const body = parseJson(nl < 0 ? '' : block.slice(nl + 1));
    if (!body) continue;
    if (head[0] === 'S') {
      current = { s: body, subs: [], git: {} };
      sessions.push(current);
    } else if (head[0] === 'A' && current && head[1] === current.s.sessionId) {
      current.subs.push({ meta: body, mtimeMs: Number(head[2]) * 1000 || 0 });
    }
  }
  return sessions.map(({ s, subs, git }) => toSession(host, s, subs, git));
}

// ---------- Polling ----------

// config.agentHosts: ["jordan", { "name": "mac", "ssh": "me@mac.local" }]. The ssh target must already work
// with key authentication (BatchMode), because the panel never answers a password prompt.
export function agentHosts(list) {
  const hosts = [];
  for (const h of Array.isArray(list) ? list : []) {
    const ssh = typeof h === 'string' ? h : h && h.ssh;
    const name = (typeof h === 'object' && h && h.name) || ssh;
    if (typeof ssh !== 'string' || !/^[A-Za-z0-9_.@:[\]-]+$/.test(ssh) || ssh.startsWith('-')) {
      console.warn(`agentHosts: ignoring ${JSON.stringify(h)}; use a host name or user@host`);
      continue;
    }
    hosts.push({ name: String(name).slice(0, 40), ssh });
  }
  return hosts;
}

// issues(): the server's current open issues, for attachIssues
export function createAgentWatcher(config, issues = () => []) {
  const localName = os.hostname().split('.')[0].toLowerCase();
  const hosts = agentHosts(config.agentHosts);
  const results = new Map(); // host name -> { name, ok, error, sessions, checkedAt }
  const inflight = new Map();
  const lastRemote = new Map();

  async function check(name, fetch) {
    if (inflight.has(name)) return inflight.get(name);
    const p = fetch()
      .then((sessions) => results.set(name, { name, ok: true, error: null, sessions: sessions || [], present: sessions !== null, checkedAt: new Date().toISOString() }))
      .catch((e) => {
        const prev = results.get(name);
        if (!prev || prev.ok) console.warn(`Agents on ${name}: ${e.message}`);
        results.set(name, { name, ok: false, error: 'unreachable', sessions: [], present: true, checkedAt: new Date().toISOString() });
      })
      .finally(() => inflight.delete(name));
    inflight.set(name, p);
    return p;
  }

  function tick() {
    check(localName, () => localSessions(localName));
    for (const h of hosts) {
      if (Date.now() - (lastRemote.get(h.name) || 0) < REMOTE_EVERY_MS) continue;
      lastRemote.set(h.name, Date.now());
      check(h.name, () => sshProbe(h.ssh).then((text) => parseProbe(h.name, text)));
    }
  }

  return {
    start(intervalMs) {
      tick();
      setInterval(tick, intervalMs).unref?.();
    },
    // Hosts with no Claude Code and no error are left out, so a machine without it shows nothing.
    snapshot() {
      const list = [...results.values()].filter((r) => r.present || !r.ok);
      return { hosts: list.map(({ name, ok, error, checkedAt }) => ({ name, ok, error, checkedAt })), sessions: attachIssues(list.flatMap((r) => r.sessions), issues()) };
    },
  };
}
