// Unit tests for the Issues label filter maths in index.html (the block between the <label-math> markers).
// Spec: docs/design/issue-label-filter.md section 7. Run: node --test test/*.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const m = html.match(/\/\/ <label-math>\n([\s\S]*?)\/\/ <\/label-math>/);
assert.ok(m, 'label-math markers present in index.html');
const api = vm.runInNewContext(`${m[1]}
({ labelCounts, labelOptions, filterIssues, labelSummary })`);
const plain = (x) => JSON.parse(JSON.stringify(x)); // arrays made in the vm context are not this realm's arrays
const labelCounts = (...a) => plain(api.labelCounts(...a));
const labelOptions = (...a) => plain(api.labelOptions(...a));
const filterIssues = (...a) => plain(api.filterIssues(...a));
const { labelSummary } = api;

// The demo.mjs fixture (lines 100-110): 11 issues, bug 4, enhancement 3, design 2, decision 1, documentation 1, security 1
const I = (repo, n, labels) => ({ repo: `acme/${repo}`, number: n, labels });
const issues = [
  I('api', 320, ['security']), I('mobile', 80, ['bug']), I('web', 144, ['bug', 'design']), I('docs', 55, ['documentation']),
  I('api', 301, ['enhancement']), I('billing', 66, ['decision']), I('infra', 214, ['bug']), I('auth', 40, ['bug']),
  I('search', 22, ['enhancement']), I('cli', 105, ['enhancement']), I('web', 146, ['design']),
];
const refs = (list) => list.map((i) => `${i.repo.split('/')[1]}#${i.number}`);
const sel = (...l) => new Set(l);

test('the label list is sorted by count, ties by name', () => {
  assert.deepEqual(labelCounts(issues, 'en-US'), [['bug', 4], ['enhancement', 3], ['design', 2], ['decision', 1], ['documentation', 1], ['security', 1]]);
});

test('ties use the locale: Turkish dotted and dotless i', () => {
  const list = [I('a', 1, ['ılık']), I('a', 2, ['iyi']), I('a', 3, ['zil'])];
  assert.deepEqual(labelCounts(list, 'tr-TR').map(([l]) => l), ['ılık', 'iyi', 'zil']);
});

test('the same label twice on one issue counts once', () => {
  assert.deepEqual(labelCounts([I('a', 1, ['bug', 'bug']), I('a', 2, ['bug'])], 'en-US'), [['bug', 2]]);
});

test('labels are exact strings: no case folding, no trimming', () => {
  const list = [I('a', 1, ['Bug']), I('b', 2, ['bug']), I('c', 3, ['bug '])];
  assert.deepEqual(labelCounts(list, 'en-US').map(([l]) => l).sort(), ['Bug', 'bug', 'bug ']);
  assert.deepEqual(refs(filterIssues(list, null, sel('bug'))), ['b#2']);
});

test('any-of: bug + design shows 5 (all-of would show 1)', () => {
  const any = filterIssues(issues, null, sel('bug', 'design'));
  assert.deepEqual(refs(any), ['mobile#80', 'web#144', 'infra#214', 'auth#40', 'web#146']);
  const allOf = issues.filter((i) => ['bug', 'design'].every((l) => i.labels.includes(l)));
  assert.equal(allOf.length, 1);
  assert.equal(any.length, 5);
});

test('an empty selection and no repo is every issue', () => {
  assert.equal(filterIssues(issues, null, sel()).length, 11);
});

test('AND with the repo filter', () => {
  assert.deepEqual(refs(filterIssues(issues, 'acme/web', sel('bug', 'design'))), ['web#144', 'web#146']);
  assert.deepEqual(refs(filterIssues(issues, 'acme/web', sel('bug'))), ['web#144']);
  assert.deepEqual(filterIssues(issues, 'acme/api', sel('bug')), []);
  assert.equal(filterIssues(issues, 'acme/api', sel()).length, 2);
});

test('an issue without labels never matches a selection, and shows with none', () => {
  const list = [I('a', 1, []), I('a', 2, ['bug']), { repo: 'acme/a', number: 3 }];
  assert.deepEqual(refs(filterIssues(list, null, sel('bug'))), ['a#2']);
  assert.equal(filterIssues(list, null, sel()).length, 3);
  assert.deepEqual(labelCounts(list, 'en-US'), [['bug', 1]]);
});

test('a selected label no issue carries stays, last, with count 0 and gone', () => {
  const noDesign = issues.filter((i) => !i.labels.includes('design'));
  const opts = labelOptions(noDesign, sel('bug', 'design'), 'en-US');
  assert.deepEqual(opts.at(-1), { label: 'design', count: 0, gone: true });
  assert.deepEqual(opts.filter((o) => o.gone).length, 1);
  assert.deepEqual(opts[0], { label: 'bug', count: 3, gone: false });
  assert.deepEqual(refs(filterIssues(noDesign, null, sel('design'))), []); // it contributes no matches
  assert.deepEqual(labelOptions(noDesign, sel(), 'en-US').some((o) => o.gone), false); // unticking removes it
  assert.equal(labelOptions(issues, sel('bug', 'design'), 'en-US').some((o) => o.gone), false); // it returns as a normal option
});

test('stale labels keep the order they were selected in', () => {
  const opts = labelOptions([I('a', 1, ['bug'])], sel('zeta', 'alpha'), 'en-US');
  assert.deepEqual(opts.map((o) => o.label), ['bug', 'zeta', 'alpha']);
});

test('counts ignore the selection and the repo filter', () => {
  assert.deepEqual(labelOptions(issues, sel('bug'), 'en-US').map((o) => o.count), [4, 3, 2, 1, 1, 1]);
});

test('the closed summary names up to two labels, then +N', () => {
  const more = (n) => `+${n}`;
  assert.equal(labelSummary(sel(), 'All', more), 'All');
  assert.equal(labelSummary(sel('bug'), 'All', more), 'bug');
  assert.equal(labelSummary(sel('bug', 'design'), 'All', more), 'bug, design');
  assert.equal(labelSummary(sel('bug', 'design', 'security'), 'All', more), 'bug, design +1');
  assert.equal(labelSummary(sel('bug', 'design', 'security', 'x'), 'All', more), 'bug, design +2');
});
