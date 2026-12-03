import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { readEvents } from '../src/journal.ts';
import type { Plan } from '../src/plan.ts';
import { runDirOf, runPlan } from '../src/runner.ts';
import type { Summary } from '../src/runner.ts';
import { agentOk, FakeHc, makePlan, tempHome, VirtualClock } from './helpers.ts';
import type { Script, Spec } from './helpers.ts';
import type { RunOptions } from '../src/hc.ts';

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

type World = { home: string; clock: VirtualClock; hc: FakeHc; plan: Plan; summary: Summary; dir: string; logs: string[] };

async function world(ids: Spec[], script: (o: RunOptions) => Script, opts: { run?: Partial<Plan['run']>; timeoutSec?: number; home?: string; before?: (w: { home: string; plan: Plan; hc: FakeHc }) => void } = {}): Promise<World> {
  const home = opts.home ?? tempHome();
  const clock = new VirtualClock();
  const hc = new FakeHc(clock, script);
  const plan = makePlan(home, ids, opts.run, opts.timeoutSec);
  opts.before?.({ home, plan, hc });
  const logs: string[] = [];
  const summary = await runPlan(plan, { hc, clock, home, reportTo: 'tP', log: (l) => logs.push(l) });
  return { home, clock, hc, plan, summary, dir: runDirOf(home, plan.run.id), logs };
}

const notes = (w: World): string[] => w.hc.sends.filter((s) => s.address === 'tP').map((s) => s.text);
const stepOf = (w: World, id: string) => w.summary.steps.find((s) => s.id === id)!;

test('five steps with a cap of two run two at a time, in plan order, and report once', async () => {
  const w = await world(['a', 'b', 'c', 'd', 'e'], () => agentOk(60_000), { run: { concurrency: 2 } });
  assert.equal(w.summary.status, 'ok');
  assert.deepEqual(w.summary.steps.map((s) => [s.id, s.status, s.verdict, s.launches]), ['a', 'b', 'c', 'd', 'e'].map((id) => [id, 'done', 'ok', 1]));
  assert.equal(w.hc.maxLive, 2);
  assert.deepEqual(w.hc.runs.map((r) => r.name), ['r1-a', 'r1-b', 'r1-c', 'r1-d', 'r1-e']);
  assert.deepEqual(w.hc.runs[0].labels, { 'herd.run': 'r1', 'herd.step': 'a' });
  assert.deepEqual(w.hc.runs[0].argv, ['agent', '--flag', `Read the file "${join(w.dir, 'briefs', 'a.md')}" and do exactly what it says.`]);
  assert.deepEqual(notes(w), [`herd r1 final status=ok summary=${join(w.dir, 'summary.json')}`]);
  assert.equal(w.hc.terminals.size, 0, 'every worker terminal is removed');
  assert.deepEqual(JSON.parse(readFileSync(join(w.dir, 'summary.json'), 'utf8')), w.summary);
  assert.equal(readEvents(w.dir).at(-2)?.type, 'run_end');
  assert.ok(!existsSync(join(w.dir, 'lock')));
});

test('a verdict of issues is a finished step, not a failed run', async () => {
  const w = await world(['a'], () => agentOk(1000, 'issues'));
  assert.deepEqual([w.summary.status, stepOf(w, 'a').verdict], ['ok', 'issues']);
});

test('a turn that ends without a result gets one repair message and can recover', async () => {
  const w = await world(['a'], () => (a) => {
    a.status('working');
    a.after(30_000, () => a.endTurn());
    a.t.onSend = () => {
      a.status('working');
      a.after(20_000, () => {
        a.write('VERDICT: ok\n');
        a.endTurn('done');
      });
    };
  });
  assert.deepEqual([stepOf(w, 'a').status, stepOf(w, 'a').launches], ['done', 1]);
  const repairs = w.hc.sends.filter((s) => s.address !== 'tP');
  assert.equal(repairs.length, 1);
  assert.match(repairs[0].text, /^herd: the result file .*[\\/]a\.md is missing, or its first line is not one of: VERDICT: ok \| VERDICT: issues\./);
});

test('a result that is still invalid after the repair fails the step and the run', async () => {
  const w = await world(['a', 'b'], (o) => (a) => {
    if (o.name === 'r1-b') return agentOk(1000)(a);
    a.status('working');
    a.after(30_000, () => {
      a.write('I think it is fine\n');
      a.endTurn();
    });
    a.t.onSend = () => {
      a.status('working');
      a.after(20_000, () => a.endTurn());
    };
  });
  assert.equal(w.summary.status, 'failed');
  assert.deepEqual([stepOf(w, 'a').status, stepOf(w, 'a').launches, stepOf(w, 'b').status], ['failed', 1, 'done']);
  assert.match(stepOf(w, 'a').reason ?? '', /^no valid result after a repair \(first line is not a verdict\)$/);
  assert.equal(readFileSync(join(w.dir, 'screens', 'a-1.txt'), 'utf8'), 'screen of f1');
  assert.equal(w.hc.terminals.size, 0);
  assert.deepEqual(notes(w), [`herd r1 final status=failed summary=${join(w.dir, 'summary.json')}`]);
});

test('an agent error relaunches the step once under a new name', async () => {
  const w = await world(['a'], (o) => (a) => {
    if (o.name === 'r1-a-2') return agentOk(5000)(a);
    a.status('working');
    a.after(10_000, () => a.status('error'));
  });
  assert.deepEqual(w.hc.runs.map((r) => r.name), ['r1-a', 'r1-a-2']);
  assert.deepEqual([stepOf(w, 'a').status, stepOf(w, 'a').launches], ['done', 2]);
  assert.deepEqual(w.hc.killed.slice(0, 1), ['f1']);
});

test('a step that times out twice fails', async () => {
  const w = await world(['a'], () => (a) => a.status('working'), { timeoutSec: 100 });
  assert.deepEqual([stepOf(w, 'a').status, stepOf(w, 'a').launches, stepOf(w, 'a').reason], ['failed', 2, 'the step timed out']);
  assert.equal(w.hc.terminals.size, 0);
});

test('a plain program that exits without a result is relaunched', async () => {
  const w = await world(['a'], (o) => (a) => {
    a.after(2000, () => {
      if (o.name === 'r1-a-2') a.write('VERDICT: ok\n');
      a.exit(0);
    });
  });
  assert.deepEqual([stepOf(w, 'a').status, stepOf(w, 'a').launches], ['done', 2]);
});

test('an agent that reports no status is reported once, and the step goes on when it starts', async () => {
  const w = await world([{ id: 'a', argv: ['codex', '--no-daemon'] }], () => (a) => {
    a.after(200_000, () => a.status('working'));
    a.after(230_000, () => {
      a.write('VERDICT: ok\n');
      a.endTurn();
    });
  });
  assert.equal(stepOf(w, 'a').status, 'done');
  assert.equal(stepOf(w, 'a').launches, 1);
  assert.deepEqual(notes(w), [`herd r1 blocker step=a detail=${join(w.dir, 'blockers', 'a.md')}`, `herd r1 final status=ok summary=${join(w.dir, 'summary.json')}`]);
  const blocked = readEvents(w.dir).find((e) => e.type === 'step_blocked')!;
  assert.ok(blocked.at >= 45_000 && blocked.at < 60_000, `blocker at ${blocked.at}`);
  assert.deepEqual(readEvents(w.dir).filter((e) => e.step === 'a').map((e) => e.type), ['step_launch_intent', 'step_launched', 'step_blocked', 'step_unblocked', 'step_done']);
});

test('a template step gives hc the template name and the task line, and its worker is an agent', async () => {
  const w = await world([{ id: 'a', template: 'build-x' }], () => (a) => {
    a.after(100_000, () => a.status('working'));
    a.after(130_000, () => {
      a.write('VERDICT: ok\n');
      a.endTurn();
    });
  });
  assert.equal(stepOf(w, 'a').status, 'done');
  assert.deepEqual(w.hc.runs[0].argv, ['build-x', `Read the file "${join(w.dir, 'briefs', 'a.md')}" and do exactly what it says.`]);
  assert.equal(notes(w).length, 2); // silent for more than 45 s: one blocker, then the final
});

test('a plain program that reports no status is left to work', async () => {
  const w = await world(['a'], () => (a) => {
    a.after(200_000, () => {
      a.write('VERDICT: ok\n');
      a.exit(0);
    });
  });
  assert.equal(stepOf(w, 'a').status, 'done');
  assert.deepEqual(notes(w), [`herd r1 final status=ok summary=${join(w.dir, 'summary.json')}`]);
});

test('a blocked worker is reported once and the step goes on when it is answered', async () => {
  const w = await world(['a'], () => (a) => {
    a.status('working');
    a.after(10_000, () => a.status('blocked'));
    a.after(100_000, () => a.status('working'));
    a.after(130_000, () => {
      a.write('VERDICT: ok\n');
      a.endTurn();
    });
  });
  assert.equal(stepOf(w, 'a').status, 'done');
  assert.deepEqual(notes(w), [`herd r1 blocker step=a detail=${join(w.dir, 'blockers', 'a.md')}`, `herd r1 final status=ok summary=${join(w.dir, 'summary.json')}`]);
  assert.match(readFileSync(join(w.dir, 'blockers', 'a.md'), 'utf8'), /hc attach f1/);
  assert.deepEqual(readEvents(w.dir).filter((e) => e.step === 'a').map((e) => e.type), ['step_launch_intent', 'step_launched', 'step_blocked', 'step_unblocked', 'step_done']);
});

test('a blocked worker that nobody answers fails the step without a relaunch', async () => {
  const w = await world(['a'], () => (a) => {
    a.status('working');
    a.after(10_000, () => a.status('blocked'));
  });
  assert.deepEqual([stepOf(w, 'a').status, stepOf(w, 'a').launches, stepOf(w, 'a').reason], ['failed', 1, 'blocked and nobody answered']);
  assert.equal(notes(w).filter((n) => n.includes('blocker')).length, 1);
});

test('an agent that never starts its turn is relaunched, then fails, with a bounded number of looks', async () => {
  const w = await world(['a'], () => (a) => a.status('idle'));
  assert.deepEqual([stepOf(w, 'a').status, stepOf(w, 'a').launches, stepOf(w, 'a').reason], ['failed', 2, 'the worker never started its turn']);
  assert.ok(w.hc.gets < 200, `${w.hc.gets} looks`);
});

test('a launch that fails is tried again', async () => {
  const w = await world(['a'], () => agentOk(1000), { before: ({ hc }) => (hc.failRuns = 1) });
  assert.deepEqual([stepOf(w, 'a').status, stepOf(w, 'a').launches], ['done', 2]);
  assert.deepEqual(w.hc.runs.map((r) => r.name), ['r1-a', 'r1-a-2']);
});

test('two launches that fail end the step', async () => {
  const w = await world(['a'], () => agentOk(1000), { before: ({ hc }) => (hc.failRuns = 2) });
  assert.deepEqual([stepOf(w, 'a').status, stepOf(w, 'a').launches], ['failed', 2]);
  assert.match(stepOf(w, 'a').reason ?? '', /^launch failed: hc run: name is taken$/);
});

test('a result file from before the launch is set aside, never accepted', async () => {
  const w = await world(
    ['a'],
    () => (a) => {
      a.status('working');
      a.after(30_000, () => a.endTurn());
      a.t.onSend = () => {
        a.write('VERDICT: issues\n');
        a.endTurn();
      };
    },
    {
      before: ({ home }) => {
        mkdirSync(runDirOf(home, 'r1'), { recursive: true });
        writeFileSync(join(runDirOf(home, 'r1'), 'a.md'), 'VERDICT: ok\n');
      },
    },
  );
  assert.equal(stepOf(w, 'a').verdict, 'issues');
  assert.equal(readdirSync(join(w.dir, 'stale')).length, 1);
});

test('a second run keeps the steps that are done and runs the rest; a changed brief runs again', async () => {
  const first = await world(['a', 'b'], (o) => (a) => {
    if (o.name.startsWith('r1-a')) return agentOk(1000)(a);
    a.status('working');
    a.after(1000, () => a.status('error'));
  });
  assert.deepEqual(first.summary.steps.map((s) => s.status), ['done', 'failed']);

  const second = await world(['a', 'b'], () => agentOk(1000, 'issues'), { home: first.home });
  assert.deepEqual(second.hc.runs.map((r) => r.name), ['r1-b']);
  assert.deepEqual(second.summary.steps.map((s) => [s.id, s.status, s.verdict]), [['a', 'done', 'ok'], ['b', 'done', 'issues']]);
  assert.deepEqual(second.logs[0], 'a: kept (ok)');

  const third = await world(['a', 'b'], () => agentOk(1000), {
    home: first.home,
    before: ({ plan }) => writeFileSync(plan.steps[0].brief, 'A different brief\n'),
  });
  assert.deepEqual(third.hc.runs.map((r) => r.name), ['r1-a']);
});

test('a worker left alive by an earlier herd on the same run is stopped first', async () => {
  const w = await world(['a'], () => agentOk(1000), {
    before: ({ hc }) => {
      hc.terminals.set('old', { address: 'old', name: 'r1-a', argv: [], labels: { 'herd.run': 'r1' }, state: 'live', status: { state: 'working' }, status_ms: 0, turn: 0, exit_code: null, events: [] });
    },
  });
  assert.deepEqual(w.hc.killed[0], 'old');
  assert.equal(stepOf(w, 'a').status, 'done');
});

test('a second herd on a run that is active is refused', async () => {
  const home = tempHome();
  mkdirSync(runDirOf(home, 'r1'), { recursive: true });
  writeFileSync(join(runDirOf(home, 'r1'), 'lock'), String(process.ppid));
  await assert.rejects(world(['a'], () => agentOk(1000), { home }), /run is already active/);
});

// ---- needs, when, sendTo ----

const by = (scripts: Record<string, Script>) => (o: RunOptions): Script => scripts[o.labels['herd.step']];
const ISSUES = { step: 'review', verdict: 'issues' };
const buildReviewFix: Spec[] = [
  'build',
  { id: 'review', needs: ['build'] },
  { id: 'fix', sendTo: 'build', needs: ['review'], when: ISSUES },
  { id: 'review2', needs: ['fix'], when: ISSUES },
];
// An agent that stays for more work: every task sent to it gets a result after ms.
const builder = (ms: number): Script => (a) => {
  agentOk(ms)(a);
  a.t.onSend = (task) => {
    a.status('working');
    a.after(ms, () => {
      a.write('VERDICT: ok\n', task);
      a.endTurn();
    });
  };
};

test('a step starts only when the steps it needs are done', async () => {
  const w = await world(['a', { id: 'b', needs: ['a'] }, 'c'], by({ a: agentOk(10_000), b: agentOk(5000), c: agentOk(1000) }));
  assert.deepEqual(w.hc.runs.map((r) => r.name), ['r1-a', 'r1-c', 'r1-b']);
  assert.ok(w.hc.runAt[2] >= 10_000, `b launched at ${w.hc.runAt[2]}`);
  assert.equal(w.summary.status, 'ok');
});

test('a failed step cancels the steps that need it, and the rest still runs', async () => {
  const w = await world(
    ['a', { id: 'b', needs: ['a'] }, { id: 'c', needs: ['b'] }, 'd'],
    by({ a: (a) => (a.status('working'), a.after(1000, () => a.status('error'))), d: agentOk(1000) }),
  );
  assert.deepEqual(w.summary.steps.map((s) => [s.id, s.status]), [['a', 'failed'], ['b', 'canceled'], ['c', 'canceled'], ['d', 'done']]);
  assert.equal(stepOf(w, 'c').reason, 'step b did not finish');
  assert.equal(w.summary.status, 'failed');
  assert.deepEqual(w.hc.runs.map((r) => r.labels['herd.step']), ['a', 'd', 'a']);
});

test('with one slot, the waiting step that comes first in the plan goes first', async () => {
  const w = await world(['a', { id: 'b', needs: ['a'] }, 'c', 'd'], () => agentOk(1000), { run: { concurrency: 1 } });
  assert.deepEqual(w.hc.runs.map((r) => r.labels['herd.step']), ['a', 'c', 'b', 'd']);
  assert.equal(w.hc.maxLive, 1);
});

test('review finds issues: the fix goes to the builder that is still alive, then a second review', async () => {
  const w = await world(buildReviewFix, by({ build: builder(10_000), review: agentOk(5000, 'issues'), review2: agentOk(5000) }));
  assert.deepEqual(w.summary.steps.map((s) => [s.id, s.status, s.verdict]), [['build', 'done', 'ok'], ['review', 'done', 'issues'], ['fix', 'done', 'ok'], ['review2', 'done', 'ok']]);
  assert.deepEqual(w.hc.runs.map((r) => r.name), ['r1-build', 'r1-review', 'r1-review2'], 'the fix launches no terminal');
  assert.deepEqual(w.hc.sends.filter((s) => s.address === 'f1').map((s) => s.text), [`Read the file "${join(w.dir, 'briefs', 'fix.md')}" and do exactly what it says.`]);
  assert.match(readFileSync(join(w.dir, 'briefs', 'fix.md'), 'utf8'), new RegExp(`^Earlier work\\. This brief continues the work of the brief at ${escapeRe(join(w.dir, 'briefs', 'build.md'))}, whose result is at ${escapeRe(join(w.dir, 'build.md'))}\\.`, 'm'));
  assert.deepEqual(w.hc.removed, ['f2', 'f1', 'f3'], 'the builder stays until the fix is done');
  assert.deepEqual(readEvents(w.dir).filter((e) => e.step === 'fix').map((e) => e.type), ['step_launch_intent', 'step_sent', 'step_done']);
  assert.equal(w.hc.terminals.size, 0);
});

test('review is ok: the fix and the second review are skipped and the builder is stopped', async () => {
  const w = await world(buildReviewFix, by({ build: builder(10_000), review: agentOk(5000) }));
  assert.deepEqual(w.summary.steps.map((s) => [s.id, s.status]), [['build', 'done'], ['review', 'done'], ['fix', 'skipped'], ['review2', 'skipped']]);
  assert.equal(w.summary.status, 'ok');
  assert.deepEqual(w.hc.sends.filter((s) => s.address !== 'tP'), []);
  assert.equal(w.hc.terminals.size, 0);
});

test('a step after a skipped step runs, and a when on a skipped step is skipped', async () => {
  const w = await world(
    ['review', { id: 'fix', needs: ['review'], when: ISSUES }, { id: 'after', needs: ['fix'] }, { id: 'recheck', needs: ['fix'], when: { step: 'fix', verdict: 'ok' } }],
    () => agentOk(1000),
  );
  assert.deepEqual(w.summary.steps.map((s) => [s.id, s.status]), [['review', 'done'], ['fix', 'skipped'], ['after', 'done'], ['recheck', 'skipped']]);
});

test('the fix launches a new worker with the builder command when the builder is gone', async () => {
  const w = await world(
    [{ id: 'build', argv: ['builder', '--model', 'x'] }, { id: 'review', needs: ['build'] }, { id: 'fix', sendTo: 'build', needs: ['review'], when: ISSUES }],
    by({
      build: (a) => a.after(2000, () => (a.write('VERDICT: ok\n'), a.exit(0))),
      review: agentOk(1000, 'issues'),
      fix: agentOk(1000),
    }),
  );
  assert.deepEqual(w.summary.steps.map((s) => [s.id, s.status]), [['build', 'done'], ['review', 'done'], ['fix', 'done']]);
  assert.deepEqual(w.hc.runs.map((r) => [r.name, ...r.argv.slice(0, 3)]), [['r1-build', 'builder', '--model', 'x'], ['r1-review', 'agent', '--flag', w.hc.runs[1].argv[2]], ['r1-fix', 'builder', '--model', 'x']]);
  assert.equal(w.hc.terminals.size, 0);
});

test('a second run keeps a finished chain, and a changed first brief runs the whole chain again', async () => {
  const chain: Spec[] = ['a', { id: 'b', needs: ['a'] }, 'c'];
  const first = await world(chain, () => agentOk(1000));
  const second = await world(chain, () => agentOk(1000), { home: first.home });
  assert.deepEqual(second.hc.runs, []);
  assert.deepEqual(second.summary.steps.map((s) => s.status), ['done', 'done', 'done']);
  const third = await world(chain, () => agentOk(1000), { home: first.home, before: ({ plan }) => writeFileSync(plan.steps[0].brief, 'Another brief\n') });
  assert.deepEqual(third.hc.runs.map((r) => r.labels['herd.step']), ['a', 'b']);
});

