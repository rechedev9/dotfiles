// Test doubles: a clock that only moves when every task is asleep, and an
// in-memory hc whose terminals follow a script.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Terminal } from '../src/classify.ts';
import { HcError } from '../src/hc.ts';
import type { Hc, RunOptions, Template } from '../src/hc.ts';
import type { Plan, Step, Verdicts } from '../src/plan.ts';

export class VirtualClock {
  t = 0;
  private timers: { at: number; seq: number; resolve: () => void }[] = [];
  private seq = 0;
  private pumping = false;
  now = (): number => this.t;
  sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      this.timers.push({ at: this.t + ms, seq: this.seq++, resolve });
      this.pump();
    });
  private pump(): void {
    if (this.pumping) return;
    this.pumping = true;
    setImmediate(() => {
      this.pumping = false;
      if (this.timers.length === 0) return;
      this.timers.sort((a, b) => a.at - b.at || a.seq - b.seq);
      const next = this.timers.shift()!;
      this.t = Math.max(this.t, next.at);
      next.resolve();
      if (this.timers.length > 0) this.pump();
    });
  }
}

export type FakeTerminal = Terminal & {
  name: string;
  argv: string[];
  labels: Record<string, string>;
  events: { at: number; fn: () => void }[];
  onSend?: (text: string) => void;
};

export type Api = {
  t: FakeTerminal;
  after(ms: number, fn: () => void): void; // relative to now
  status(state: string | null): void;
  endTurn(state?: string): void; // idle (or done) and one more turn
  exit(code: number): void;
  write(text: string, task?: string): void; // the result file named in the brief of the launch, or of a later task
};
export type Script = (api: Api) => void;

// The result path, read the way a worker reads it: from the brief herd rendered.
export function outputOfTask(task: string): string {
  const brief = /^Read the file "(.+)" and do exactly what it says\.$/.exec(task)?.[1];
  if (!brief) throw new Error('no task line');
  const out = /^- Write your result to this file: (.+)$/m.exec(readFileSync(brief, 'utf8'))?.[1];
  if (!out) throw new Error('no result path in the brief');
  return out;
}
export const outputOf = (argv: string[]): string => outputOfTask(argv.at(-1) ?? '');

export class FakeHc implements Hc {
  terminals = new Map<string, FakeTerminal>();
  runs: RunOptions[] = [];
  runAt: number[] = [];
  sends: { address: string; text: string }[] = [];
  killed: string[] = [];
  removed: string[] = [];
  gets = 0;
  maxLive = 0;
  failRuns = 0; // the next n runs fail
  private n = 0;
  private clock: VirtualClock;
  private script: (o: RunOptions) => Script;

  constructor(clock: VirtualClock, script: (o: RunOptions) => Script) {
    this.clock = clock;
    this.script = script;
  }

  private advance(): void {
    for (const t of this.terminals.values()) {
      t.events.sort((a, b) => a.at - b.at);
      while (t.events.length > 0 && t.events[0].at <= this.clock.now()) t.events.shift()!.fn();
    }
  }

  private api(t: FakeTerminal): Api {
    const set = (state: string | null): void => {
      t.status = state === null ? null : { state };
      t.status_ms = this.clock.now();
    };
    return {
      t,
      after: (ms, fn) => void t.events.push({ at: this.clock.now() + ms, fn }),
      status: set,
      endTurn: (state = 'idle') => {
        set(state);
        t.turn += 1;
      },
      exit: (code) => {
        t.state = 'finished';
        t.exit_code = code;
        t.events = [];
      },
      write: (text, task) => {
        const path = task ? outputOfTask(task) : outputOf(t.argv);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text);
      },
    };
  }

  async run(o: RunOptions): Promise<{ address: string }> {
    this.runs.push(o);
    this.runAt.push(this.clock.now());
    if (this.failRuns > 0) {
      this.failRuns--;
      throw new HcError('name_taken', 'hc run: name is taken', 1);
    }
    const address = 'f' + ++this.n;
    const t: FakeTerminal = { address, name: o.name, argv: o.argv, labels: o.labels, state: 'live', status: null, status_ms: null, turn: 0, exit_code: null, pid: 1000 + this.n, parent: 'tP', events: [] };
    this.terminals.set(address, t);
    this.maxLive = Math.max(this.maxLive, this.terminals.size);
    this.script(o)(this.api(t));
    return { address };
  }
  async get(address: string): Promise<Terminal | null> {
    this.gets++;
    this.advance();
    const t = this.terminals.get(address);
    return t ? { address: t.address, state: t.state, status: t.status, status_ms: t.status_ms, turn: t.turn, exit_code: t.exit_code, pid: t.pid, parent: t.parent } : null;
  }
  async wait(address: string, timeoutSec: number): Promise<void> {
    const end = this.clock.now() + timeoutSec * 1000;
    for (;;) {
      this.advance();
      const t = this.terminals.get(address);
      if (!t || t.state === 'finished' || (t.status !== null && t.status.state !== 'working')) return;
      if (this.clock.now() >= end) return;
      const next = Math.min(end, ...t.events.map((e) => e.at));
      await this.clock.sleep(Math.max(1, next - this.clock.now()));
    }
  }
  async send(address: string, text: string): Promise<void> {
    this.advance();
    this.sends.push({ address, text });
    const t = this.terminals.get(address);
    if (!t) return; // the report target is not one of ours
    if (t.state === 'finished') throw new HcError('finished', 'hc send: the terminal has finished', 11);
    if (t.status?.state === 'blocked') throw new HcError('blocked', 'hc send: blocked', 9);
    t.onSend?.(text);
  }
  async read(address: string): Promise<string> {
    return `screen of ${address}`;
  }
  async kill(address: string): Promise<void> {
    this.killed.push(address);
    const t = this.terminals.get(address);
    if (t) {
      t.state = 'finished';
      t.events = [];
    }
  }
  async rm(address: string): Promise<void> {
    this.removed.push(address);
    this.terminals.delete(address);
  }
  async list(labels: Record<string, string>): Promise<string[]> {
    return [...this.terminals.values()].filter((t) => t.state === 'live' && Object.entries(labels).every(([k, v]) => t.labels[k] === v)).map((t) => t.address);
  }
  async templates(): Promise<Template[]> {
    return [];
  }
}

export const VERDICTS: Verdicts = { ok: 'nothing changes behavior', issues: 'something changes behavior or breaks the build' };

export function tempHome(): string {
  return mkdtempSync(join(tmpdir(), 'herd-test-'));
}

export type Spec = string | (Partial<Step> & { id: string });

// A validated plan with one brief file per step. A spec is a step id, or the fields that differ.
export function makePlan(home: string, specs: Spec[], run: Partial<Plan['run']> = {}, timeoutSec?: number): Plan {
  mkdirSync(join(home, 'in'), { recursive: true });
  return {
    version: 1,
    run: { id: 'r1', cwd: home, ...run },
    steps: specs.map((spec) => {
      const more = typeof spec === 'string' ? { id: spec } : spec;
      const brief = join(home, 'in', more.id + '.md');
      writeFileSync(brief, `Brief of ${more.id}\n`);
      return { ...(more.sendTo || more.template ? {} : { argv: ['agent', '--flag'] }), brief, output: more.id + '.md', verdicts: VERDICTS, ...(timeoutSec ? { timeoutSec } : {}), ...more };
    }),
  };
}

// Scripts for the common workers.
export const agentOk = (ms: number, verdict = 'ok'): Script => (a) => {
  a.status('working');
  a.after(ms, () => {
    a.write(`VERDICT: ${verdict}\n\nbody\n`);
    a.endTurn();
  });
};
