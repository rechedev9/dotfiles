import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkOutput, renderBrief, repairText, taskLine } from '../src/contract.ts';

const verdicts = { ok: 'fine', issues: 'not fine' };

test('checkOutput', async (t) => {
  const rows: { name: string; text: string | null; want: string }[] = [
    { name: 'valid', text: 'VERDICT: ok\nbody', want: 'ok' },
    { name: 'valid with BOM and CRLF', text: '\uFEFFVERDICT: issues\r\nbody', want: 'issues' },
    { name: 'only the verdict line', text: 'VERDICT: ok', want: 'ok' },
    { name: 'missing file', text: null, want: '!result file is missing' },
    { name: 'empty file', text: '', want: '!first line is not a verdict' },
    { name: 'verdict not on the first line', text: '\nVERDICT: ok', want: '!first line is not a verdict' },
    { name: 'trailing text on the line', text: 'VERDICT: ok (fine)', want: '!first line is not a verdict' },
    { name: 'wrong case', text: 'Verdict: ok', want: '!first line is not a verdict' },
    { name: 'verdict outside the plan', text: 'VERDICT: maybe', want: '!verdict "maybe" is not in the plan' },
    { name: 'prototype key is not a verdict', text: 'VERDICT: constructor', want: '!verdict "constructor" is not in the plan' },
  ];
  for (const row of rows) {
    await t.test(row.name, () => {
      const got = checkOutput(row.text, verdicts);
      assert.equal(got.ok ? got.verdict : '!' + got.reason, row.want);
    });
  }
});

test('renderBrief appends the same contract to every brief', () => {
  const rendered = renderBrief('Do the thing.\n\n', '/run/out.md', verdicts);
  assert.ok(rendered.startsWith('Do the thing.\n\n---\n'));
  assert.match(rendered, /^- Write your result to this file: \/run\/out\.md$/m);
  assert.match(rendered, /^  VERDICT: ok    \(fine\)$/m);
  assert.match(rendered, /^  VERDICT: issues    \(not fine\)$/m);
});

test('the task line and the repair carry paths and verdict names only', () => {
  assert.equal(taskLine('/run/briefs/a.md'), 'Read the file "/run/briefs/a.md" and do exactly what it says.');
  assert.equal(
    repairText('/run/briefs/a.md', '/run/a.md', verdicts),
    'herd: the result file /run/a.md is missing, or its first line is not one of: VERDICT: ok | VERDICT: issues. Write it as the contract at the end of "/run/briefs/a.md" says, then stop.',
  );
});
