// Checks a plan before anything is launched. Pure: the file system and the
// template list come in through ctx.
import { isAbsolute, posix, resolve } from 'node:path';
import { ancestors, findCycle } from './graph.ts';
import type { Template } from './hc.ts';
import { programName } from './plan.ts';
import type { Plan, Step } from './plan.ts';

export type Ctx = {
  planDir: string;
  isFile(path: string): boolean;
  isDir(path: string): boolean;
  templates: Template[];
};

// Names herd uses inside a run directory.
export const RESERVED = ['briefs', 'screens', 'blockers', 'stale', 'journal.jsonl', 'summary.json', 'lock'];

const RUN_ID = /^[a-z0-9][a-z0-9-]{0,11}$/;
const STEP_ID = /^[a-z0-9][a-z0-9-]{0,15}$/;
const VERDICT = /^[a-z][a-z0-9_]*$/;
const STEP_KEYS = ['id', 'argv', 'template', 'sendTo', 'brief', 'output', 'verdicts', 'timeoutSec', 'needs', 'when', 'owns'];
const RUN_KEYS = ['id', 'cwd', 'concurrency'];
const PLAN_KEYS = ['version', 'run', 'steps'];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const posInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0;
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string' && x.length > 0);
// Paths inside the run directory and run.cwd use forward slashes on every OS, so
// `..\\x` and `briefs\\a.md` are caught on Windows as they are elsewhere.
const rel = (p: string): string => posix.normalize(p.replaceAll('\\', '/'));
const inside = (p: string): boolean => !isAbsolute(p) && !/^[A-Za-z]:/.test(p) && p !== '..' && !p.startsWith('../');

function unknownKeys(where: string, value: Record<string, unknown>, known: string[], problems: string[]): void {
  for (const key of Object.keys(value)) {
    if (!known.includes(key)) problems.push(`${where}: field "${key}" is not supported`);
  }
}

// One path prefix covers another when it is the same path or a directory above it.
const covers = (a: string, b: string): boolean => a === '.' || a === b || b.startsWith(a + '/');

export function validatePlan(raw: unknown, ctx: Ctx): { plan?: Plan; problems: string[] } {
  const problems: string[] = [];
  if (!isObject(raw)) return { problems: ['plan: must be a JSON object'] };
  unknownKeys('plan', raw, PLAN_KEYS, problems);
  if (raw.version !== 1) problems.push('plan.version: must be 1');

  const run = raw.run;
  let runId = '';
  let cwd = '';
  let concurrency: number | undefined;
  if (!isObject(run)) {
    problems.push('plan.run: must be an object');
  } else {
    unknownKeys('plan.run', run, RUN_KEYS, problems);
    if (typeof run.id !== 'string' || !RUN_ID.test(run.id)) problems.push('plan.run.id: 1-12 characters of a-z 0-9 -, not starting with -');
    else runId = run.id;
    if (typeof run.cwd !== 'string' || !isAbsolute(run.cwd)) problems.push('plan.run.cwd: must be an absolute path');
    else if (!ctx.isDir(run.cwd)) problems.push(`plan.run.cwd: ${run.cwd} is not a directory`);
    else cwd = run.cwd;
    if (run.concurrency !== undefined) {
      if (!posInt(run.concurrency)) problems.push('plan.run.concurrency: must be a positive integer');
      else concurrency = run.concurrency;
    }
  }

  const steps: Step[] = [];
  const at = new Map<string, string>(); // step id -> where it is in the plan, for messages
  if (!Array.isArray(raw.steps) || raw.steps.length === 0) {
    problems.push('plan.steps: must be a non-empty array');
  } else {
    const outputs = new Set<string>();
    raw.steps.forEach((s: unknown, i: number) => {
      const here = `plan.steps[${i}]`;
      if (!isObject(s)) return void problems.push(`${here}: must be an object`);
      unknownKeys(here, s, STEP_KEYS, problems);
      const before = problems.length;

      if (typeof s.id !== 'string' || !STEP_ID.test(s.id)) problems.push(`${here}.id: 1-16 characters of a-z 0-9 -, not starting with -`);
      else if (at.has(s.id)) problems.push(`${here}.id: "${s.id}" is used twice`);
      else at.set(s.id, here);

      const argv = s.argv;
      if ([argv, s.template, s.sendTo].filter((v) => v !== undefined).length !== 1) problems.push(`${here}: must have exactly one of argv, template and sendTo`);
      if (s.template !== undefined && (typeof s.template !== 'string' || !ctx.templates.some((t) => t.name === s.template))) {
        problems.push(`${here}.template: must be the name of an hc template (see hc templates)`);
      } else if (typeof s.template === 'string') {
        const command = ctx.templates.find((t) => t.name === s.template)!.command.trim().split(/\s+/);
        if (programName(command[0]) === 'codex' && !command.includes('--no-daemon')) {
          problems.push(`${here}.template: the command of "${s.template}" runs codex without --no-daemon, which it needs under hc`);
        }
      }
      if (argv !== undefined) {
        if (!strings(argv) || argv.length === 0) {
          problems.push(`${here}.argv: must be a non-empty array of non-empty strings`);
        } else {
          if (/\s/.test(argv[0])) problems.push(`${here}.argv[0]: is the program name and has no spaces; put each argument in its own item`);
          if (ctx.templates.some((t) => t.name === argv[0])) problems.push(`${here}.argv[0]: "${argv[0]}" is also the name of an hc template, so hc would run the template`);
          if (programName(argv[0]) === 'codex' && !argv.includes('--no-daemon')) problems.push(`${here}.argv: codex needs --no-daemon under hc`);
        }
      }
      if (s.sendTo !== undefined && (typeof s.sendTo !== 'string' || s.sendTo.length === 0)) problems.push(`${here}.sendTo: must be a step id`);

      let brief = '';
      if (typeof s.brief !== 'string' || s.brief.length === 0) problems.push(`${here}.brief: must be a path to the brief file`);
      else {
        brief = resolve(ctx.planDir, s.brief);
        if (!ctx.isFile(brief)) problems.push(`${here}.brief: ${brief} is not a file`);
      }

      if (typeof s.output !== 'string' || s.output.length === 0) problems.push(`${here}.output: must be a path relative to the run directory`);
      else {
        const out = rel(s.output);
        if (!inside(out) || RESERVED.some((r) => covers(r, out))) {
          problems.push(`${here}.output: must stay inside the run directory and outside ${RESERVED.join(', ')}`);
        } else if (outputs.has(out)) problems.push(`${here}.output: "${out}" is used twice`);
        else if (out === '.' || [...outputs].some((o) => covers(o, out) || covers(out, o))) problems.push(`${here}.output: "${out}" must be a file, not the directory of another output`);
        else outputs.add(out);
      }

      const verdicts = s.verdicts;
      if (!isObject(verdicts) || Object.keys(verdicts).length === 0) {
        problems.push(`${here}.verdicts: must map at least one verdict to its definition`);
      } else {
        for (const [name, definition] of Object.entries(verdicts)) {
          if (!VERDICT.test(name)) problems.push(`${here}.verdicts: "${name}" must be lowercase letters, digits and _`);
          if (typeof definition !== 'string' || definition.trim().length === 0) problems.push(`${here}.verdicts.${name}: must say when this verdict applies`);
        }
      }

      if (s.timeoutSec !== undefined && !posInt(s.timeoutSec)) problems.push(`${here}.timeoutSec: must be a positive integer`);

      if (s.needs !== undefined) {
        if (!strings(s.needs)) problems.push(`${here}.needs: must be an array of step ids`);
        else if (new Set(s.needs).size !== s.needs.length) problems.push(`${here}.needs: names a step twice`);
        else if (s.needs.includes(s.id as string)) problems.push(`${here}.needs: a step cannot need itself`);
      }

      const when = s.when;
      if (when !== undefined) {
        if (!isObject(when) || typeof when.step !== 'string' || typeof when.verdict !== 'string' || Object.keys(when).length !== 2) {
          problems.push(`${here}.when: must be {"step": <id>, "verdict": <verdict>}`);
        }
      }

      let owns: string[] | undefined;
      if (s.owns !== undefined) {
        if (!strings(s.owns) || s.owns.length === 0) problems.push(`${here}.owns: must be a non-empty array of paths relative to run.cwd`);
        else {
          owns = s.owns.map((p) => rel(p).replace(/\/$/, ''));
          if (!owns.every(inside)) problems.push(`${here}.owns: every path must stay inside run.cwd`);
        }
      }

      if (problems.length === before) {
        steps.push({
          id: s.id as string,
          ...(argv !== undefined ? { argv: argv as string[] } : s.template !== undefined ? { template: s.template as string } : { sendTo: s.sendTo as string }),
          brief,
          output: rel(s.output as string),
          verdicts: verdicts as Record<string, string>,
          ...(s.timeoutSec !== undefined ? { timeoutSec: s.timeoutSec as number } : {}),
          ...(s.needs !== undefined ? { needs: s.needs as string[] } : {}),
          ...(when !== undefined ? { when: when as { step: string; verdict: string } } : {}),
          ...(owns !== undefined ? { owns } : {}),
        });
      }
    });
  }
  if (problems.length > 0) return { problems };

  // Rules between steps.
  const byId = new Map(steps.map((s) => [s.id, s]));
  for (const s of steps) {
    for (const need of s.needs ?? []) {
      if (!byId.has(need)) problems.push(`${at.get(s.id)}.needs: there is no step "${need}"`);
    }
  }
  const cycle = findCycle(steps);
  if (cycle) problems.push(`plan.steps: the needs of ${cycle.join(' -> ')} form a cycle`);
  if (problems.length > 0) return { problems };

  const above = ancestors(steps);
  const ordered = (a: string, b: string): boolean => above.get(a)!.has(b) || above.get(b)!.has(a);
  for (const s of steps) {
    const here = at.get(s.id);
    if (s.when) {
      const source = byId.get(s.when.step);
      if (!source) problems.push(`${here}.when: there is no step "${s.when.step}"`);
      else if (!above.get(s.id)!.has(source.id)) problems.push(`${here}.when: step "${source.id}" must be in needs, directly or through other steps`);
      else if (!Object.hasOwn(source.verdicts, s.when.verdict)) problems.push(`${here}.when: "${s.when.verdict}" is not a verdict of step "${source.id}"`);
    }
    if (s.sendTo !== undefined) {
      const target = byId.get(s.sendTo);
      if (!target) problems.push(`${here}.sendTo: there is no step "${s.sendTo}"`);
      else if (!target.argv && !target.template) problems.push(`${here}.sendTo: step "${target.id}" launches no worker; name the step that has argv or template`);
      else if (!above.get(s.id)!.has(target.id)) problems.push(`${here}.sendTo: step "${target.id}" must be in needs, directly or through other steps`);
    }
  }
  for (let i = 0; i < steps.length; i++) {
    for (let j = i + 1; j < steps.length; j++) {
      const [a, b] = [steps[i], steps[j]];
      if (ordered(a.id, b.id)) continue;
      if (a.sendTo !== undefined && a.sendTo === b.sendTo) {
        problems.push(`${at.get(b.id)}.sendTo: steps "${a.id}" and "${b.id}" use the worker of "${a.sendTo}" and neither needs the other, so they could run at the same time`);
      }
      const clash = (a.owns ?? []).flatMap((p) => (b.owns ?? []).filter((q) => covers(p, q) || covers(q, p)).map((q) => [p, q]))[0];
      if (clash) {
        problems.push(`${at.get(b.id)}.owns: "${clash[1]}" overlaps "${clash[0]}" of step "${a.id}", and neither step needs the other, so they could run at the same time`);
      }
    }
  }

  if (problems.length > 0) return { problems };
  return { plan: { version: 1, run: { id: runId, cwd, ...(concurrency ? { concurrency } : {}) }, steps }, problems };
}
