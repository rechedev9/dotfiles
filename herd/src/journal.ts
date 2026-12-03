// The append-only record of a run, and the lock that keeps two herds off one run.
import { appendFileSync, closeSync, existsSync, fsyncSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type Event = { at: number; type: string; step?: string; [key: string]: unknown };

export function appendEvent(runDir: string, event: Event): void {
  const fd = openSync(join(runDir, 'journal.jsonl'), 'a');
  try {
    appendFileSync(fd, JSON.stringify(event) + '\n');
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

// A torn last line (a crash in the middle of a write) is ignored.
export function readEvents(runDir: string): Event[] {
  const path = join(runDir, 'journal.jsonl');
  if (!existsSync(path)) return [];
  const events: Event[] = [];
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      events.push(JSON.parse(line));
    } catch {
      // torn line
    }
  }
  return events;
}

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as { code?: string }).code === 'EPERM';
  }
};

// The pid of the herd that holds the run, or null. A lock left by a dead herd does not count.
export function activePid(runDir: string): number | null {
  const path = join(runDir, 'lock');
  if (!existsSync(path)) return null;
  const pid = Number(readFileSync(path, 'utf8').trim());
  return Number.isInteger(pid) && pid > 0 && alive(pid) ? pid : null;
}

export function takeLock(runDir: string): () => void {
  const pid = activePid(runDir);
  if (pid !== null && pid !== process.pid) throw new Error(`run is already active (herd pid ${pid})`);
  writeFileSync(join(runDir, 'lock'), String(process.pid));
  return () => rmSync(join(runDir, 'lock'), { force: true });
}

export type StepView = { step: string; status: string; verdict?: string; launches: number; reason?: string };

// What the journal says about each step, for `herd status`.
export function foldSteps(events: Event[]): StepView[] {
  const views = new Map<string, StepView>();
  for (const e of events) {
    if (!e.step) continue;
    const v = views.get(e.step) ?? { step: e.step, status: 'pending', launches: 0 };
    if (e.type === 'step_launched' || e.type === 'step_sent') Object.assign(v, { status: 'running', launches: v.launches + 1, verdict: undefined, reason: undefined });
    else if (e.type === 'step_skipped') v.status = 'skipped';
    else if (e.type === 'step_canceled') Object.assign(v, { status: 'canceled', reason: `step ${e.because} did not finish` });
    else if (e.type === 'step_blocked') v.status = 'blocked';
    else if (e.type === 'step_unblocked' || e.type === 'step_repair') v.status = 'running';
    else if (e.type === 'step_done' || e.type === 'step_resumed') Object.assign(v, { status: 'done', verdict: e.verdict as string });
    else if (e.type === 'step_failed') Object.assign(v, { status: 'failed', reason: e.reason as string });
    views.set(e.step, v);
  }
  return [...views.values()];
}
