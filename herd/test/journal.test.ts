import assert from 'node:assert/strict';
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { activePid, appendEvent, foldSteps, readEvents, takeLock } from '../src/journal.ts';
import { tempHome } from './helpers.ts';

test('events survive a torn last line', () => {
  const dir = tempHome();
  appendEvent(dir, { at: 1, type: 'run_start' });
  appendEvent(dir, { at: 2, type: 'step_launched', step: 'a' });
  appendFileSync(join(dir, 'journal.jsonl'), '{"at":3,"type":"step_do');
  assert.deepEqual(readEvents(dir).map((e) => e.type), ['run_start', 'step_launched']);
});

test('foldSteps gives the last word of the journal on each step', () => {
  const at = 0;
  const views = foldSteps([
    { at, type: 'run_start' },
    { at, type: 'step_launched', step: 'a' },
    { at, type: 'step_done', step: 'a', verdict: 'ok' },
    { at, type: 'step_launched', step: 'b' },
    { at, type: 'step_blocked', step: 'b' },
    { at, type: 'step_unblocked', step: 'b' },
    { at, type: 'step_launched', step: 'c' },
    { at, type: 'step_launched', step: 'c' },
    { at, type: 'step_failed', step: 'c', reason: 'the step timed out' },
    { at, type: 'step_resumed', step: 'd', verdict: 'issues' },
  ]);
  assert.deepEqual(views, [
    { step: 'a', status: 'done', verdict: 'ok', launches: 1, reason: undefined },
    { step: 'b', status: 'running', verdict: undefined, launches: 1, reason: undefined },
    { step: 'c', status: 'failed', verdict: undefined, launches: 2, reason: 'the step timed out' },
    { step: 'd', status: 'done', verdict: 'issues', launches: 0 },
  ]);
});

test('a lock counts only while its herd is alive', () => {
  const dir = tempHome();
  assert.equal(activePid(dir), null);
  writeFileSync(join(dir, 'lock'), '999999999');
  assert.equal(activePid(dir), null, 'a dead pid');
  const release = takeLock(dir);
  assert.equal(activePid(dir), process.pid);
  release();
  assert.equal(activePid(dir), null);
  writeFileSync(join(dir, 'lock'), String(process.ppid));
  assert.throws(() => takeLock(dir), /run is already active/);
});
