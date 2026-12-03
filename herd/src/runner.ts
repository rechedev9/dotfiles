// Runs a validated plan: launches each step's worker through hc, watches it,
// applies the step rules and records everything in the run directory.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { classify } from './classify.ts';
import { checkOutput, renderBrief, repairText, taskLine } from './contract.ts';
import { topoOrder } from './graph.ts';
import type { Hc } from './hc.ts';
import { appendEvent, readEvents, takeLock } from './journal.ts';
import { isAgent, LIMITS } from './plan.ts';
import type { Limits, Plan, Step } from './plan.ts';
import { initial, launched, lost, observe, repaired } from './step.ts';
import type { Effect, StepLimits } from './step.ts';

export type Clock = { now(): number; sleep(ms: number): Promise<void> };

export type Deps = {
  hc: Hc;
  clock: Clock;
  home: string; // the herd home; runs live in <home>/runs/<run id>
  reportTo: string | null; // terminal that gets the blocker and final messages
  log(line: string): void;
  limits?: Limits;
};

export type StepSummary = {
  id: string;
  status: 'done' | 'failed' | 'skipped' | 'canceled';
  verdict?: string;
  output: string;
  launches: number;
  reason?: string;
};
export type Summary = { run: string; status: 'ok' | 'failed'; dir: string; steps: StepSummary[] };

export const runDirOf = (home: string, runId: string): string => join(home, 'runs', runId);

const read = (path: string): string | null => (existsSync(path) ? readFileSync(path, 'utf8') : null);

export async function runPlan(plan: Plan, deps: Deps): Promise<Summary> {
  const { hc, clock, log } = deps;
  const limits = deps.limits ?? LIMITS;
  const runId = plan.run.id;
  const dir = runDirOf(deps.home, runId);
  for (const sub of ['briefs', 'screens', 'blockers', 'stale']) mkdirSync(join(dir, sub), { recursive: true });
  const release = takeLock(dir);
  const journal = (type: string, fields: Record<string, unknown> = {}): void => appendEvent(dir, { at: clock.now(), type, ...fields });

  const live = new Set<string>(); // every terminal this herd started and did not remove
  const workers = new Map<string, string>(); // step that launched it -> a worker kept for later sendTo steps
  const users = new Map<string, Set<string>>(); // step -> the sendTo steps that still may use its worker
  for (const s of plan.steps) {
    if (s.sendTo) users.set(s.sendTo, (users.get(s.sendTo) ?? new Set()).add(s.id));
  }
  const stop = async (address: string): Promise<void> => {
    await hc.kill(address);
    await hc.rm(address);
    live.delete(address);
    for (const [owner, a] of workers) if (a === address) workers.delete(owner);
  };

  const notify = async (text: string): Promise<void> => {
    if (!deps.reportTo) return;
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        await hc.send(deps.reportTo, text);
        journal('notified', { text });
        return;
      } catch (e) {
        journal('notify_failed', { text, attempt, error: (e as Error).message });
        await clock.sleep(10_000 * attempt);
      }
    }
  };

  try {
    const previous = readEvents(dir);
    journal('run_start', { steps: plan.steps.map((s) => s.id), resumed: previous.length > 0 });
    // Workers of an earlier herd on this run must not outlive it.
    for (const address of await hc.list({ 'herd.run': runId })) {
      await hc.kill(address);
      await hc.rm(address);
    }

    const doneHash = new Map<string, string>();
    for (const e of previous) {
      if (e.type === 'step_done' && e.step) doneHash.set(e.step, String(e.hash));
      if ((e.type === 'step_launched' || e.type === 'step_sent') && e.step) doneHash.delete(e.step);
    }

    const byId = new Map(plan.steps.map((s) => [s.id, s]));
    const index = new Map(plan.steps.map((s, i) => [s.id, i]));
    const outputOf = (s: Step): string => join(dir, s.output);
    const briefOf = (s: Step): string => join(dir, 'briefs', s.id + '.md');
    const order = topoOrder(plan.steps);

    // A step's hash covers its own definition and brief and the hashes of the steps it needs,
    // so a change upstream runs everything downstream again.
    const rendered = new Map<string, string>();
    const hashes = new Map<string, string>();
    for (const id of order) {
      const s = byId.get(id) as Step;
      const target = s.sendTo ? (byId.get(s.sendTo) as Step) : undefined;
      const text = renderBrief(readFileSync(s.brief, 'utf8'), outputOf(s), s.verdicts, target && { brief: briefOf(target), output: outputOf(target) });
      rendered.set(id, text);
      const h = createHash('sha256').update(JSON.stringify(s)).update('\n').update(text);
      for (const need of s.needs ?? []) h.update('\n').update(hashes.get(need) as string);
      hashes.set(id, h.digest('hex'));
    }

    // Slots go to the waiting step that comes first in the plan.
    let free = plan.run.concurrency ?? limits.concurrency;
    const waiting: { i: number; go: () => void }[] = [];
    const acquire = (i: number): Promise<void> => (free > 0 ? (free--, Promise.resolve()) : new Promise((go) => waiting.push({ i, go })));
    const releaseSlot = (): void => {
      if (waiting.length === 0) return void free++;
      waiting.sort((a, b) => a.i - b.i);
      (waiting.shift() as { go: () => void }).go();
    };

    const results = new Map<string, Promise<StepSummary>>();

    const runStep = async (step: Step): Promise<StepSummary> => {
      const outputPath = outputOf(step);
      const briefPath = briefOf(step);
      const hash = hashes.get(step.id) as string;
      const owner = step.sendTo ?? step.id; // the step whose worker does this step
      const launches = byId.get(owner) as Step;
      const launcher = launches.argv ?? [launches.template as string];
      const agent = launches.template !== undefined || isAgent(launcher); // a template starts an agent
      const stepLimits: StepLimits = { ...limits, timeoutSec: step.timeoutSec ?? limits.timeoutSec };
      const output = () => checkOutput(read(outputPath), step.verdicts);
      const end = (status: StepSummary['status'], more: Partial<StepSummary> = {}): StepSummary => ({ id: step.id, status, output: outputPath, launches: 0, ...more });

      try {
        const needs = await Promise.all((step.needs ?? []).map((n) => results.get(n) as Promise<StepSummary>));
        const broken = needs.find((n) => n.status === 'failed' || n.status === 'canceled');
        if (broken) {
          journal('step_canceled', { step: step.id, because: broken.id });
          log(`${step.id}: canceled (step ${broken.id} did not finish)`);
          return end('canceled', { reason: `step ${broken.id} did not finish` });
        }
        if (step.when) {
          const source = await (results.get(step.when.step) as Promise<StepSummary>);
          if (source.status === 'skipped' || source.verdict !== step.when.verdict) {
            journal('step_skipped', { step: step.id });
            log(`${step.id}: skipped (${source.id} is ${source.verdict ?? source.status}, not ${step.when.verdict})`);
            return end('skipped');
          }
        }
        if (doneHash.get(step.id) === hash) {
          const kept = output();
          if (kept.ok) {
            journal('step_resumed', { step: step.id, verdict: kept.verdict });
            log(`${step.id}: kept (${kept.verdict})`);
            return end('done', { verdict: kept.verdict });
          }
        }

        await acquire(index.get(step.id) as number);
        try {
          let s = initial();
          let effects: Effect[] = [{ type: 'launch' }];
          // The terminal the effects act on. A relaunch drops it from the state before its kill and remove run.
          let address: string | undefined;
          let silent = agent; // an agent is silent until herd sees its first status
          for (;;) {
            while (effects.length > 0) {
              const effect = effects.shift() as Effect;
              if (effect.type === 'launch') {
                const attempt = s.launches + 1;
                if (existsSync(outputPath)) renameSync(outputPath, join(dir, 'stale', `${step.id}.${attempt}.${clock.now()}`));
                mkdirSync(dirname(outputPath), { recursive: true });
                writeFileSync(briefPath, rendered.get(step.id) as string);

                // A sendTo step goes to the live worker of its owner when that worker is free.
                let sent = false;
                const kept = step.sendTo ? workers.get(owner) : undefined;
                if (kept) {
                  const terminal = await hc.get(kept);
                  const free = terminal !== null && terminal.state === 'live' && terminal.status !== null && !['working', 'blocked', 'error'].includes(terminal.status.state);
                  if (free) {
                    journal('step_launch_intent', { step: step.id, attempt, sendTo: kept, hash });
                    try {
                      await hc.send(kept, taskLine(briefPath));
                      address = kept;
                      s = launched(s, kept, clock.now(), terminal.turn);
                      journal('step_sent', { step: step.id, attempt, address: kept });
                      log(`${step.id}: sent to ${kept}`);
                      sent = true;
                    } catch (e) {
                      journal('step_send_failed', { step: step.id, attempt, error: (e as Error).message });
                    }
                  }
                  if (!sent) await stop(kept);
                }
                if (sent) continue;

                const name = attempt === 1 ? `${runId}-${step.id}` : `${runId}-${step.id}-${attempt}`;
                journal('step_launch_intent', { step: step.id, attempt, name, hash });
                try {
                  const started = await hc.run({ name, cwd: plan.run.cwd, labels: { 'herd.run': runId, 'herd.step': step.id }, argv: [...launcher, taskLine(briefPath)] });
                  live.add(started.address);
                  address = started.address;
                  if (step.sendTo) workers.set(owner, started.address);
                  s = launched(s, started.address, clock.now());
                  journal('step_launched', { step: step.id, attempt, address: started.address });
                  log(`${step.id}: launched as ${started.address}`);
                } catch (e) {
                  journal('step_launch_failed', { step: step.id, attempt, error: (e as Error).message });
                  address = undefined;
                  const next = lost({ ...s, address: undefined }, `launch failed: ${(e as Error).message}`, stepLimits, false);
                  s = next.state;
                  effects.push(...next.effects);
                }
              } else if (effect.type === 'repair' && address) {
                try {
                  await hc.send(address, repairText(briefPath, outputPath, step.verdicts));
                  s = repaired(s, effect.turn, clock.now());
                  journal('step_repair', { step: step.id });
                  log(`${step.id}: asked for a valid result`);
                } catch (e) {
                  const next = lost(s, `repair could not be sent: ${(e as Error).message}`, stepLimits);
                  s = next.state;
                  effects.push(...next.effects);
                }
              } else if (effect.type === 'capture' && address) {
                writeFileSync(join(dir, 'screens', `${step.id}-${s.launches || 1}.txt`), await hc.read(address, 200));
              } else if (effect.type === 'kill' && address) {
                await hc.kill(address);
              } else if (effect.type === 'remove' && address) {
                await stop(address);
              } else if (effect.type === 'release' && address) {
                // A worker that later sendTo steps may use stays; the last of those steps stops it.
                if (!step.sendTo) {
                  if ((users.get(step.id)?.size ?? 0) > 0) workers.set(step.id, address);
                  else await stop(address);
                }
              } else if (effect.type === 'blocker' && address) {
                const detail = join(dir, 'blockers', step.id + '.md');
                writeFileSync(detail, `# Step ${step.id} is blocked\n\nTerminal: ${address}\n\nA person must answer it in that terminal (\`hc attach ${address}\`).\n\n## Screen\n\n\`\`\`text\n${await hc.read(address, 80)}\n\`\`\`\n`);
                journal('step_blocked', { step: step.id, address });
                log(`${step.id}: blocked`);
                await notify(`herd ${runId} blocker step=${step.id} detail=${detail}`);
              }
            }

            if (s.phase === 'done') {
              journal('step_done', { step: step.id, verdict: s.verdict, hash });
              log(`${step.id}: done (${s.verdict})`);
              return end('done', { verdict: s.verdict, launches: s.launches });
            }
            if (s.phase === 'failed') {
              journal('step_failed', { step: step.id, reason: s.reason });
              log(`${step.id}: failed (${s.reason})`);
              return end('failed', { launches: s.launches, reason: s.reason });
            }

            const worker = address as string;
            const started = clock.now();
            if (s.phase === 'running') await hc.wait(worker, silent ? limits.silentSec : limits.waitSec);
            const minimum = (s.phase === 'blocked' ? limits.pollBlockedSec : limits.pollMinSec) * 1000;
            const waited = clock.now() - started;
            if (waited < minimum) await clock.sleep(minimum - waited);

            const wasBlocked = s.phase === 'blocked';
            const seen = classify(await hc.get(worker), s.baselineTurn, agent);
            silent = seen.kind === 'silent';
            const next = observe(s, seen, output(), clock.now(), stepLimits);
            s = next.state;
            effects = next.effects;
            if (wasBlocked && s.phase === 'running') journal('step_unblocked', { step: step.id });
          }
        } finally {
          releaseSlot();
        }
      } finally {
        if (step.sendTo) {
          const left = users.get(step.sendTo) as Set<string>;
          left.delete(step.id);
          const idle = workers.get(step.sendTo);
          if (left.size === 0 && idle) await stop(idle);
        }
      }
    };

    for (const id of order) results.set(id, runStep(byId.get(id) as Step));
    const steps = await Promise.all(plan.steps.map((s) => results.get(s.id) as Promise<StepSummary>));
    const summary: Summary = { run: runId, status: steps.every((s) => s.status === 'done' || s.status === 'skipped') ? 'ok' : 'failed', dir, steps };
    const summaryPath = join(dir, 'summary.json');
    writeFileSync(summaryPath, JSON.stringify(summary, null, 2) + '\n');
    journal('run_end', { status: summary.status });
    await notify(`herd ${runId} final status=${summary.status} summary=${summaryPath}`);
    return summary;
  } finally {
    for (const address of live) {
      await hc.kill(address);
      await hc.rm(address);
    }
    release();
  }
}
