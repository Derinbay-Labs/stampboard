// Unit tests for the Actions run filter in server.mjs (the block between the <active-runs> markers).
// Issue: stampboard#96. Run: node --test test/*.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const src = readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
const m = src.match(/\/\/ <active-runs>\n([\s\S]*?)\/\/ <\/active-runs>/);
assert.ok(m, 'active-runs markers present in server.mjs');
const { activeRuns, RUNS_PAGE } = vm.runInNewContext(`${m[1]}\n({ activeRuns, RUNS_PAGE })`);
const ids = (page) => JSON.parse(JSON.stringify(activeRuns(page).map((r) => r.id)));

test('keeps every status other than completed, in page order', () => {
  const statuses = ['in_progress', 'completed', 'queued', 'pending', 'waiting', 'requested', 'completed'];
  const page = { workflow_runs: statuses.map((status, id) => ({ id, status })) };
  assert.deepEqual(ids(page), [0, 2, 3, 4, 5]);
});

test('an empty or missing run list gives no runs', () => {
  assert.deepEqual(ids({ workflow_runs: [] }), []);
  assert.deepEqual(ids({}), []);
});

test('reads the largest page the API allows', () => {
  assert.equal(RUNS_PAGE, 100);
});
