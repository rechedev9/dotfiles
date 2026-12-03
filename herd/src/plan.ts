// The plan format and the fixed limits of a run.
export type Verdicts = Record<string, string>;

export type Step = {
  id: string;
  argv?: string[]; // launches a worker for this step, or
  template?: string; // launches it from an hc template, which holds the command and the rules of the role, or
  sendTo?: string; // gives the brief to the worker that the named step launched
  brief: string; // absolute path after validation
  output: string; // path relative to the run directory
  verdicts: Verdicts;
  timeoutSec?: number;
  needs?: string[]; // steps that must end first
  when?: { step: string; verdict: string }; // run only if that step gave that verdict
  owns?: string[]; // path prefixes, relative to run.cwd, that the step may change
};

export type Plan = {
  version: 1;
  run: { id: string; cwd: string; concurrency?: number };
  steps: Step[];
};

export const LIMITS = {
  launches: 2, // launches per step, the first one included
  repairs: 1, // repair messages per launch
  timeoutSec: 3600, // default step timeout
  startupGraceSec: 180, // an agent that never starts its turn
  silentSec: 45, // an agent that reports no status: it shows a dialog that hc does not see
  blockedTimeoutSec: 1800, // a blocked worker nobody answers
  invalidDebounceSec: 10, // a turn that ended without a valid result must be seen twice
  pollMinSec: 3, // minimum time between two looks at one worker
  pollBlockedSec: 15,
  waitSec: 120, // one hc wait
  concurrency: 5,
};

export type Limits = typeof LIMITS;

// Programs that report a status to hc. Any other program works until it exits.
const AGENTS = ['claude', 'codex'];
// The bare program name, also for a Windows path or a .exe, .cmd or .bat launcher.
export const programName = (path: string): string => (path.split(/[\\/]/).pop() ?? '').replace(/\.(exe|cmd|bat)$/i, '');
export const isAgent = (argv: string[]): boolean => AGENTS.includes(programName(argv[0] ?? ''));
