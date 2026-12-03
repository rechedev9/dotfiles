// The only code that knows the hc command line.
import { execFile } from 'node:child_process';
import type { Terminal } from './classify.ts';

export class HcError extends Error {
  kind: string;
  exit: number | null;
  constructor(kind: string, message: string, exit: number | null) {
    super(message);
    this.kind = kind;
    this.exit = exit;
  }
}

export type RunOptions = { name: string; cwd: string; labels: Record<string, string>; argv: string[] };

export type Template = { name: string; command: string };

export interface Hc {
  run(o: RunOptions): Promise<{ address: string }>;
  get(address: string): Promise<Terminal | null>; // null when hc does not know it
  wait(address: string, timeoutSec: number): Promise<void>; // returns on any news or on the timeout
  send(address: string, text: string): Promise<void>;
  read(address: string, lines: number): Promise<string>;
  kill(address: string): Promise<void>;
  rm(address: string): Promise<void>;
  list(labels: Record<string, string>): Promise<string[]>; // addresses of live terminals
  templates(): Promise<Template[]>;
}

type Raw = { code: number | null; stdout: string; stderr: string };

function call(bin: string, args: string[], timeoutSec: number): Promise<Raw> {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: timeoutSec * 1000, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? ((err as { code: number }).code) : null) : 0;
      resolve({ code, stdout: String(stdout), stderr: String(stderr) });
    });
  });
}

function fail(raw: Raw, what: string): HcError {
  try {
    const parsed = JSON.parse(raw.stderr.trim().split('\n').pop() ?? '');
    if (parsed?.error?.kind) return new HcError(parsed.error.kind, `${what}: ${parsed.error.message}`, raw.code);
  } catch {
    // not JSON: fall through
  }
  return new HcError(raw.code === null ? 'timeout' : 'failed', `${what}: ${raw.stderr.trim() || 'exit ' + raw.code}`, raw.code);
}

const labelArgs = (labels: Record<string, string>): string[] => Object.entries(labels).flatMap(([k, v]) => ['--label', `${k}=${v}`]);

export function realHc(bin = 'hc'): Hc {
  return {
    async run(o) {
      const raw = await call(bin, ['run', '--bg', '--json', '--no-notify', '--name', o.name, '--cwd', o.cwd, ...labelArgs(o.labels), '--', ...o.argv], 120);
      if (raw.code !== 0) throw fail(raw, 'hc run');
      const address = JSON.parse(raw.stdout).address;
      if (typeof address !== 'string') throw new HcError('failed', 'hc run: no address in the answer', raw.code);
      return { address };
    },
    async get(address) {
      const raw = await call(bin, ['get', address, '--json'], 60);
      if (raw.code === 0) return JSON.parse(raw.stdout) as Terminal;
      const err = fail(raw, 'hc get');
      if (err.kind === 'not_found') return null;
      throw err;
    },
    async wait(address, timeoutSec) {
      await call(bin, ['wait', address, '--json', '--timeout', String(timeoutSec)], timeoutSec + 30);
    },
    async send(address, text) {
      const raw = await call(bin, ['send', '--json', address, text], 150);
      if (raw.code !== 0) throw fail(raw, 'hc send');
    },
    async read(address, lines) {
      const raw = await call(bin, ['read', '--lines', String(lines), address], 60);
      return raw.code === 0 ? raw.stdout : '';
    },
    async kill(address) {
      await call(bin, ['kill', address, '--json'], 60);
    },
    async rm(address) {
      await call(bin, ['rm', address, '--json'], 60);
    },
    async list(labels) {
      const raw = await call(bin, ['ls', '--json', ...labelArgs(labels)], 60);
      if (raw.code !== 0) throw fail(raw, 'hc ls');
      return (JSON.parse(raw.stdout).terminals as { address: string }[]).map((t) => t.address);
    },
    async templates() {
      const raw = await call(bin, ['templates', '--json'], 60);
      if (raw.code !== 0) throw fail(raw, 'hc templates');
      return (JSON.parse(raw.stdout).templates as Template[]).map((t) => ({ name: t.name, command: t.command }));
    },
  };
}
