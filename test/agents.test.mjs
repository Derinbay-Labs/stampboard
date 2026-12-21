// Which issue an agent session works on (#104): git branch, worktree folder, then the repo's running status comment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { repoOfRemote, issueOfGit, parseProbe, attachIssues } from '../agents.mjs';

test('repoOfRemote reads owner/repo from GitHub remotes only', () => {
  assert.equal(repoOfRemote('git@github.com:Derinbay-Labs/netpano.git'), 'Derinbay-Labs/netpano');
  assert.equal(repoOfRemote('https://github.com/Derinbay-Labs/stampboard'), 'Derinbay-Labs/stampboard');
  assert.equal(repoOfRemote('https://github.com/acme/web.app.git\n'), 'acme/web.app');
  assert.equal(repoOfRemote('https://gitlab.com/acme/web.git'), null);
  assert.equal(repoOfRemote(null), null);
});

test('issueOfGit prefers the branch, then a worktrees/<name>-<n> folder', () => {
  assert.equal(issueOfGit('C:\\dev\\x\\netpano', 'chore/709-device-shots'), 709);
  assert.equal(issueOfGit('/x/netpano', 'feat/104-agent-issues'), 104);
  assert.equal(issueOfGit('/x/netpano', '42-quick-fix'), 42);
  assert.equal(issueOfGit('/x/worktrees/netpano-709', 'fix/12-other'), 12);
  assert.equal(issueOfGit('C:\\dev\\derinbay-labs\\worktrees\\netpano-709', 'HEAD'), 709);
  assert.equal(issueOfGit('/x/worktrees/netpano-709', 'master'), 709);
  for (const b of ['master', 'main', 'renovate/node-26.x', 'release/1.2.0', 'feat/new-ui']) assert.equal(issueOfGit('/x/netpano', b), null, b);
  assert.equal(issueOfGit('/x/builds/netpano-709', 'master'), null);
  assert.equal(issueOfGit(null, null), null);
});

test('parseProbe carries a session\'s git line and still reads its subagents', () => {
  const s = (id, cwd) => JSON.stringify({ sessionId: id, cwd, name: id, status: 'busy' });
  const text = [
    '==S', s('a1', '/Users/me/worktrees/netpano-709'),
    '==G chore/709-device-shots git@github.com:Derinbay-Labs/netpano.git',
    '==A a1 1797874607', JSON.stringify({ agentType: 'code-reviewer', description: 'Review PR 710' }),
    '==S', s('b2', '/Users/me/odaplan'),
    '==G - -',
    '==S', s('c3', '/gone'),
    '',
  ].join('\n');
  const [a, b, c] = parseProbe('jordan', text);
  assert.equal(a.repo, 'Derinbay-Labs/netpano');
  assert.equal(a.issueNumber, 709);
  assert.equal(b.repo, null);
  assert.equal(b.issueNumber, null);
  assert.equal(c.repo, null);
});

const issue = (repo, number, title, agentStatus = null) => ({ repo, number, title, url: `https://github.com/${repo}/issues/${number}`, agentStatus });
const session = (name, repo, issueNumber, subagents = []) => ({ host: 'kobe', name, repo, issueNumber, subagents });

test('attachIssues links git issues with their titles, and a bare link when the issue is not listed', () => {
  const [a, b] = attachIssues(
    [session('dev', 'Derinbay-Labs/netpano', 709), session('old', 'Derinbay-Labs/netpano', 12)],
    [issue('derinbay-labs/NETPANO', 709, 'Device screenshots')],
  );
  assert.deepEqual(a.issue, { repo: 'derinbay-labs/NETPANO', number: 709, title: 'Device screenshots', url: 'https://github.com/derinbay-labs/NETPANO/issues/709' });
  assert.deepEqual(b.issue, { repo: 'Derinbay-Labs/netpano', number: 12, title: null, url: 'https://github.com/Derinbay-Labs/netpano/issues/12' });
  assert.equal('repo' in a || 'issueNumber' in a, false, 'internal fields stay on the server');
});

test('attachIssues gives a lead on the default branch its repo\'s one running issue, only when unambiguous', () => {
  const issues = [issue('o/odaplan', 50, 'Room planner', 'running'), issue('o/odaplan', 51, 'Done one', 'done'), issue('o/two', 1, 'A', 'running'), issue('o/two', 2, 'B', 'running')];
  const [lead, two, , dupA, dupB, none] = attachIssues([
    session('lead-odaplan', 'o/odaplan', null),
    session('lead-two', 'o/two', null),
    session('dev', 'o/odaplan-other', 3),
    session('x', 'o/dup', null), session('y', 'o/dup', null),
    session('plain', null, null),
  ], [...issues, issue('o/dup', 9, 'D', 'running')]);
  assert.equal(lead.issue.number, 50);
  assert.equal(two.issue, null, 'two running issues: no guess');
  assert.equal(dupA.issue, null, 'two sessions in one repo: no guess');
  assert.equal(dupB.issue, null);
  assert.equal(none.issue, null);
});

test('attachIssues: a subagent names its own listed issue with #N, else inherits the session\'s', () => {
  const [s] = attachIssues(
    [session('lead', 'o/web', 138, [
      { type: 'backend-developer', description: '#140 proration endpoint' },
      { type: 'code-reviewer', description: 'Review PR #141' },
      { type: 'qa-engineer', description: 'Verify the slice' },
    ])],
    [issue('o/web', 138, 'Billing'), issue('o/web', 140, 'Proration')],
  );
  assert.deepEqual(s.subagents.map((a) => a.issue.number), [140, 138, 138]);
  const [bare] = attachIssues([session('solo', null, null, [{ type: 'Explore', description: '#5' }])], []);
  assert.equal(bare.subagents[0].issue, null);
});
