// herd validate | run | status
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { realHc } from './hc.ts';
import type { Template } from './hc.ts';
import { activePid, foldSteps, readEvents } from './journal.ts';
import { runDirOf, runPlan } from './runner.ts';
import { validatePlan } from './validate.ts';

const USAGE = `usage:
  herd validate <plan.json>   check a plan; nothing is launched
  herd run <plan.json>        run a plan, or resume it
  herd status <run id|dir>    what the journal says about each step`;

// Workers start in run.cwd, so every path they get must be absolute.
const home = (): string => resolve(process.env.HERD_HOME ?? join(homedir(), '.herd'));
const isFile = (p: string): boolean => existsSync(p) && statSync(p).isFile();
const isDir = (p: string): boolean => existsSync(p) && statSync(p).isDirectory();

async function load(planArg: string) {
  const planPath = resolve(planArg);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(planPath, 'utf8'));
  } catch (e) {
    return { problems: [`${planPath}: ${(e as Error).message}`] };
  }
  const hc = realHc();
  let templates: Template[] = [];
  try {
    templates = await hc.templates();
  } catch (e) {
    return { problems: [`cannot ask hc for its templates: ${(e as Error).message}`] };
  }
  return { hc, ...validatePlan(raw, { planDir: dirname(planPath), isFile, isDir, templates }) };
}

async function main(argv: string[]): Promise<number> {
  const [command, arg] = argv;
  if (!command || !arg || argv.length !== 2) {
    console.error(USAGE);
    return 2;
  }

  if (command === 'validate' || command === 'run') {
    const loaded = await load(arg);
    if (!loaded.plan || !loaded.hc) {
      for (const p of loaded.problems) console.error(p);
      return 2;
    }
    if (command === 'validate') {
      console.log(`ok: ${loaded.plan.steps.length} step(s), run "${loaded.plan.run.id}"`);
      return 0;
    }

    const hc = loaded.hc;
    // herd reports to its parent only when it is the program of its own terminal.
    // Started inside an agent's terminal, its output and exit code are the report.
    let reportTo: string | null = null;
    const self = process.env.HC_TERMINAL_ID;
    if (self) {
      const terminal = await hc.get(self).catch(() => null);
      // On Windows herd starts through a launcher (herd.cmd, or a shell script), so the
      // program of the terminal is the parent of this process.
      const mine = terminal && (terminal.pid === process.pid || (process.platform === 'win32' && terminal.pid === process.ppid));
      if (mine) reportTo = terminal.parent ?? null;
    }
    // Notes that hc types into this terminal are not input for herd.
    process.stdin.on('data', () => {});
    process.stdin.on('error', () => {});

    const controller = { stopping: false };
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
      process.on(signal, () => {
        if (controller.stopping) return;
        controller.stopping = true;
        console.error(`herd: ${signal}, stopping`);
        hc.list({ 'herd.run': loaded.plan!.run.id })
          .then(async (addresses) => {
            for (const a of addresses) {
              await hc.kill(a);
              await hc.rm(a);
            }
          })
          .catch(() => {})
          .finally(() => process.exit(130));
      });
    }

    try {
      const summary = await runPlan(loaded.plan, {
        hc,
        clock: { now: () => Date.now(), sleep: (ms) => new Promise((r) => setTimeout(r, ms)) },
        home: home(),
        reportTo,
        log: (line) => console.log(line),
      });
      console.log(`run ${summary.run}: ${summary.status} (${join(summary.dir, 'summary.json')})`);
      return summary.status === 'ok' ? 0 : 1;
    } catch (e) {
      console.error(`herd: ${(e as Error).message}`);
      return 1;
    }
  }

  if (command === 'status') {
    const dir = isAbsolute(arg) || /[\\/]/.test(arg) ? resolve(arg) : runDirOf(home(), arg);
    const events = readEvents(dir);
    if (events.length === 0) {
      console.error(`no journal in ${dir}`);
      return 2;
    }
    const ended = events.findLast((e) => e.type === 'run_end');
    const lastStart = events.findLastIndex((e) => e.type === 'run_start');
    const closed = ended && events.indexOf(ended) > lastStart;
    console.log(`run: ${closed ? ended.status : activePid(dir) !== null ? 'running' : 'stopped before the end'}`);
    for (const v of foldSteps(events)) {
      console.log([v.step, v.status, v.verdict ?? '-', `launches=${v.launches}`, v.reason ?? ''].join('  ').trimEnd());
    }
    return 0;
  }

  console.error(USAGE);
  return 2;
}

main(process.argv.slice(2)).then((code) => process.exit(code));
