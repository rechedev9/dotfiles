import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { validatePlan } from '../src/validate.ts';
import type { Ctx } from '../src/validate.ts';

// resolve() gives these paths the form of the OS, a drive letter and backslashes on Windows.
const P = { a: resolve('/plans/a.md'), b: resolve('/abs/b.md'), missing: resolve('/plans/missing.md') };
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ctx: Ctx = {
  planDir: resolve('/plans'),
  isFile: (p) => p === P.a || p === P.b,
  isDir: (p) => p === '/repo',
  templates: [
    { name: 'reviewer', command: 'claude --model opus' },
    { name: 'codex-ok', command: '/opt/homebrew/bin/codex --no-daemon --yolo' },
    { name: 'codex-bad', command: 'codex --yolo -m gpt-6.2-astra' },
  ],
};
const step = (over: Record<string, unknown> = {}) => ({ id: 'a', argv: ['codex', '--no-daemon'], brief: 'a.md', output: 'a.md', verdicts: { ok: 'fine' }, ...over });
const b = (over: Record<string, unknown> = {}) => step({ id: 'b', output: 'b.md', ...over });
const plan = (over: Record<string, unknown> = {}) => ({ version: 1, run: { id: 'r1', cwd: '/repo' }, steps: [step()], ...over });

test('a step can launch from an hc template, and a later step can use its worker', () => {
  const { plan: got, problems } = validatePlan(plan({ steps: [step({ argv: undefined, template: 'reviewer' }), step({ id: 'b', output: 'b.md', argv: undefined, sendTo: 'a', needs: ['a'] })] }), ctx);
  assert.deepEqual(problems, []);
  assert.deepEqual(got?.steps.map((s) => [s.id, s.argv, s.template, s.sendTo]), [['a', undefined, 'reviewer', undefined], ['b', undefined, undefined, 'a']]);
});

test('a template whose command runs codex with --no-daemon, or runs another program, is accepted', () => {
  for (const template of ['codex-ok', 'reviewer']) {
    assert.deepEqual(validatePlan(plan({ steps: [step({ argv: undefined, template })] }), ctx).problems, [], template);
  }
});

test('a valid plan comes back with absolute brief paths', () => {
  const { plan: got, problems } = validatePlan(plan({ steps: [step(), step({ id: 'b', brief: P.b, output: 'sub/b.md', timeoutSec: 60 })] }), ctx);
  assert.deepEqual(problems, []);
  assert.deepEqual(got?.steps.map((s) => [s.id, s.brief, s.output, s.timeoutSec]), [['a', P.a, 'a.md', undefined], ['b', P.b, 'sub/b.md', 60]]);
});

test('a build, review and fix plan is valid', () => {
  const { plan: got, problems } = validatePlan(
    plan({
      steps: [
        step({ id: 'build', output: 'build.md', owns: ['src/a'] }),
        step({ id: 'build2', output: 'build2.md', owns: ['src/ab'] }),
        step({ id: 'review', output: 'review.md', needs: ['build'], verdicts: { ok: 'fine', issues: 'not fine' } }),
        step({ id: 'fix', output: 'fix.md', argv: undefined, sendTo: 'build', needs: ['review'], when: { step: 'review', verdict: 'issues' }, owns: ['src/a/'] }),
        step({ id: 'fix2', output: 'fix2.md', argv: undefined, sendTo: 'build', needs: ['fix'] }),
      ],
    }),
    ctx,
  );
  assert.deepEqual(problems, []);
  assert.deepEqual(got?.steps.map((s) => [s.id, s.argv ? 'argv' : s.sendTo, s.owns]), [['build', 'argv', ['src/a']], ['build2', 'argv', ['src/ab']], ['review', 'argv', undefined], ['fix', 'build', ['src/a']], ['fix2', 'build', undefined]]);
});

test('validatePlan problems', async (t) => {
  const rows: { name: string; plan: unknown; want: RegExp }[] = [
    { name: 'not an object', plan: [], want: /^plan: must be a JSON object$/ },
    { name: 'wrong version', plan: plan({ version: 2 }), want: /^plan\.version: must be 1$/ },
    { name: 'unknown plan field', plan: plan({ extra: 1 }), want: /^plan: field "extra" is not supported$/ },
    { name: 'run id too long', plan: plan({ run: { id: 'abcdefghijklm', cwd: '/repo' } }), want: /^plan\.run\.id:/ },
    { name: 'run id with uppercase', plan: plan({ run: { id: 'R1', cwd: '/repo' } }), want: /^plan\.run\.id:/ },
    { name: 'relative cwd', plan: plan({ run: { id: 'r1', cwd: 'repo' } }), want: /^plan\.run\.cwd: must be an absolute path$/ },
    { name: 'cwd is not a directory', plan: plan({ run: { id: 'r1', cwd: '/nope' } }), want: /^plan\.run\.cwd: \/nope is not a directory$/ },
    { name: 'concurrency zero', plan: plan({ run: { id: 'r1', cwd: '/repo', concurrency: 0 } }), want: /^plan\.run\.concurrency:/ },
    { name: 'no steps', plan: plan({ steps: [] }), want: /^plan\.steps: must be a non-empty array$/ },
    { name: 'duplicate step id', plan: plan({ steps: [step(), step({ output: 'b.md' })] }), want: /\.id: "a" is used twice$/ },
    { name: 'step id with underscore', plan: plan({ steps: [step({ id: 'a_b' })] }), want: /\.id: 1-16 characters/ },
    { name: 'unknown step field', plan: plan({ steps: [step({ retries: 3 })] }), want: /field "retries" is not supported$/ },
    { name: 'argv and sendTo together', plan: plan({ steps: [step(), step({ id: 'b', output: 'b.md', sendTo: 'a', needs: ['a'] })] }), want: /steps\[1\]: must have exactly one of argv, template and sendTo$/ },
    { name: 'argv and template together', plan: plan({ steps: [step({ template: 'reviewer' })] }), want: /must have exactly one of argv, template and sendTo$/ },
    { name: 'template that hc does not have', plan: plan({ steps: [step({ argv: undefined, template: 'nobody' })] }), want: /\.template: must be the name of an hc template/ },
    { name: 'neither argv nor sendTo', plan: plan({ steps: [step({ argv: undefined })] }), want: /must have exactly one of argv, template and sendTo$/ },
    { name: 'needs an unknown step', plan: plan({ steps: [step({ needs: ['x'] })] }), want: /\.needs: there is no step "x"$/ },
    { name: 'needs itself', plan: plan({ steps: [step({ needs: ['a'] })] }), want: /\.needs: a step cannot need itself$/ },
    { name: 'needs a step twice', plan: plan({ steps: [step(), b({ needs: ['a', 'a'] })] }), want: /\.needs: names a step twice$/ },
    { name: 'needs form a cycle', plan: plan({ steps: [step({ needs: ['b'] }), b({ needs: ['a'] })] }), want: /^plan\.steps: the needs of a -> b form a cycle$/ },
    { name: 'when on a step that is not needed', plan: plan({ steps: [step(), b({ when: { step: 'a', verdict: 'ok' } })] }), want: /\.when: step "a" must be in needs, directly or through other steps$/ },
    { name: 'when on an unknown step', plan: plan({ steps: [step(), b({ when: { step: 'x', verdict: 'ok' } })] }), want: /\.when: there is no step "x"$/ },
    { name: 'when on a verdict the step does not have', plan: plan({ steps: [step(), b({ needs: ['a'], when: { step: 'a', verdict: 'issues' } })] }), want: /\.when: "issues" is not a verdict of step "a"$/ },
    { name: 'when with an extra field', plan: plan({ steps: [step(), b({ needs: ['a'], when: { step: 'a', verdict: 'ok', not: true } })] }), want: /\.when: must be \{"step": <id>, "verdict": <verdict>\}$/ },
    { name: 'sendTo an unknown step', plan: plan({ steps: [step(), b({ argv: undefined, sendTo: 'x' })] }), want: /\.sendTo: there is no step "x"$/ },
    { name: 'sendTo a step that is not needed', plan: plan({ steps: [step(), b({ argv: undefined, sendTo: 'a' })] }), want: /\.sendTo: step "a" must be in needs, directly or through other steps$/ },
    { name: 'sendTo a step without a worker', plan: plan({ steps: [step(), b({ argv: undefined, sendTo: 'a', needs: ['a'] }), b({ id: 'c', output: 'c.md', argv: undefined, sendTo: 'b', needs: ['b'] })] }), want: /\.sendTo: step "b" launches no worker; name the step that has argv or template$/ },
    { name: 'two steps on one worker at the same time', plan: plan({ steps: [step(), b({ argv: undefined, sendTo: 'a', needs: ['a'] }), b({ id: 'c', output: 'c.md', argv: undefined, sendTo: 'a', needs: ['a'] })] }), want: /\.sendTo: steps "b" and "c" use the worker of "a" and neither needs the other/ },
    { name: 'owns leaves the working directory', plan: plan({ steps: [step({ owns: ['../x'] })] }), want: /\.owns: every path must stay inside run\.cwd$/ },
    { name: 'owns is empty', plan: plan({ steps: [step({ owns: [] })] }), want: /\.owns: must be a non-empty array/ },
    { name: 'parallel steps own the same path', plan: plan({ steps: [step({ owns: ['src/a.ts'] }), b({ owns: ['src/a.ts'] })] }), want: /\.owns: "src\/a\.ts" overlaps "src\/a\.ts" of step "a"/ },
    { name: 'parallel steps own a directory and a file in it', plan: plan({ steps: [step({ owns: ['src/'] }), b({ owns: ['./src/a.ts'] })] }), want: /\.owns: "src\/a\.ts" overlaps "src" of step "a"/ },
    { name: 'empty argv', plan: plan({ steps: [step({ argv: [] })] }), want: /\.argv: must be a non-empty array/ },
    { name: 'argv as one shell line', plan: plan({ steps: [step({ argv: ['codex --no-daemon'] })] }), want: /\.argv\[0\]: is the program name/ },
    { name: 'argv names a template', plan: plan({ steps: [step({ argv: ['reviewer'] })] }), want: /is also the name of an hc template/ },
    { name: 'template whose command runs codex without --no-daemon', plan: plan({ steps: [step({ argv: undefined, template: 'codex-bad' })] }), want: /plan\.steps\[0\]\.template: the command of "codex-bad" runs codex without --no-daemon, which it needs under hc$/ },
    { name: 'codex without --no-daemon', plan: plan({ steps: [step({ argv: ['/opt/homebrew/bin/codex', '--yolo'] })] }), want: /codex needs --no-daemon under hc$/ },
    { name: 'brief is not a file', plan: plan({ steps: [step({ brief: 'missing.md' })] }), want: new RegExp(`\\.brief: ${escape(P.missing)} is not a file$`) },
    { name: 'output leaves the run directory', plan: plan({ steps: [step({ output: '../a.md' })] }), want: /\.output: must stay inside the run directory/ },
    { name: 'absolute output', plan: plan({ steps: [step({ output: '/tmp/a.md' })] }), want: /\.output: must stay inside the run directory/ },
    { name: 'output over the journal', plan: plan({ steps: [step({ output: 'journal.jsonl' })] }), want: /\.output: must stay inside the run directory/ },
    { name: 'output inside briefs', plan: plan({ steps: [step({ output: 'briefs/a.md' })] }), want: /\.output: must stay inside the run directory/ },
    { name: 'output leaves the run directory through backslashes', plan: plan({ steps: [step({ output: '..\\a.md' })] }), want: /\.output: must stay inside the run directory/ },
    { name: 'output inside briefs through backslashes', plan: plan({ steps: [step({ output: 'briefs\\a.md' })] }), want: /\.output: must stay inside the run directory/ },
    { name: 'output on another drive', plan: plan({ steps: [step({ output: 'C:a.md' })] }), want: /\.output: must stay inside the run directory/ },
    { name: 'owns leaves the working directory through backslashes', plan: plan({ steps: [step({ owns: ['..\\x'] })] }), want: /\.owns: every path must stay inside run\.cwd$/ },
    { name: 'parallel steps own a directory and a file in it, with backslashes', plan: plan({ steps: [step({ owns: ['src\\'] }), b({ owns: ['src\\a.ts'] })] }), want: /\.owns: "src\/a\.ts" overlaps "src" of step "a"/ },
    { name: 'codex.exe without --no-daemon', plan: plan({ steps: [step({ argv: ['C:\\tools\\codex.exe', '--yolo'] })] }), want: /codex needs --no-daemon under hc$/ },
    { name: 'duplicate output', plan: plan({ steps: [step(), step({ id: 'b', output: './a.md' })] }), want: /\.output: "a\.md" is used twice$/ },
    { name: 'output is the run directory', plan: plan({ steps: [step({ output: '.' })] }), want: /\.output: "\." must be a file/ },
    { name: 'output is the directory of another output', plan: plan({ steps: [step({ output: 'a/b.md' }), step({ id: 'b', output: 'a' })] }), want: /\.output: "a" must be a file/ },
    { name: 'no verdicts', plan: plan({ steps: [step({ verdicts: {} })] }), want: /\.verdicts: must map at least one verdict/ },
    { name: 'verdict name with uppercase', plan: plan({ steps: [step({ verdicts: { OK: 'fine' } })] }), want: /\.verdicts: "OK" must be lowercase/ },
    { name: 'verdict without a definition', plan: plan({ steps: [step({ verdicts: { ok: ' ' } })] }), want: /\.verdicts\.ok: must say when this verdict applies$/ },
    { name: 'timeout not an integer', plan: plan({ steps: [step({ timeoutSec: 1.5 })] }), want: /\.timeoutSec: must be a positive integer$/ },
  ];
  for (const row of rows) {
    await t.test(row.name, () => {
      const { plan: got, problems } = validatePlan(row.plan, ctx);
      assert.equal(got, undefined);
      assert.ok(problems.some((p) => row.want.test(p)), `no problem matches ${row.want}: ${JSON.stringify(problems)}`);
    });
  }
});
