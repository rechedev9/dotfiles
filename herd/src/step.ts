// The life of one step, as pure functions: given what herd sees, what the
// step becomes and what herd must do. No I/O here.
import type { Seen } from './classify.ts';
import type { Output } from './contract.ts';

export type Phase = 'pending' | 'running' | 'blocked' | 'done' | 'failed';

export type StepState = {
  phase: Phase;
  launches: number;
  repairs: number; // repairs sent in the current launch
  address?: string;
  baselineTurn: number;
  launchedAt: number;
  waitingSince: number; // when herd last gave the worker something to do
  invalidSince?: number;
  blockedSince?: number;
  blockerFor?: number | null; // status_ms of the block already reported
  blockedOn?: 'blocked' | 'silent'; // what herd saw when it asked for a person
  verdict?: string;
  reason?: string;
};

export type Effect =
  | { type: 'launch' }
  | { type: 'repair'; turn: number }
  | { type: 'capture' }
  | { type: 'kill' }
  | { type: 'remove' }
  | { type: 'release' } // the step is done with the worker
  | { type: 'blocker' };

export type StepLimits = {
  launches: number;
  repairs: number;
  timeoutSec: number;
  startupGraceSec: number;
  silentSec: number;
  blockedTimeoutSec: number;
  invalidDebounceSec: number;
};

export type Result = { state: StepState; effects: Effect[] };

export const initial = (): StepState => ({ phase: 'pending', launches: 0, repairs: 0, baselineTurn: 0, launchedAt: 0, waitingSince: 0 });

// baselineTurn is 0 for a new worker, and the worker's turn counter when the brief went to a live one.
export function launched(s: StepState, address: string, now: number, baselineTurn = 0): StepState {
  return { phase: 'running', launches: s.launches + 1, repairs: 0, address, baselineTurn, launchedAt: now, waitingSince: now };
}

export function repaired(s: StepState, turn: number, now: number): StepState {
  return { ...s, repairs: s.repairs + 1, baselineTurn: turn, waitingSince: now, invalidSince: undefined };
}

// A launch that did not start, or a worker lost for the given reason.
export function lost(s: StepState, reason: string, limits: StepLimits, counted = true): Result {
  const launches = counted ? s.launches : s.launches + 1;
  const stop: Effect[] = s.address ? [{ type: 'capture' }, { type: 'kill' }, { type: 'remove' }] : [];
  if (launches < limits.launches) {
    return { state: { ...initial(), launches }, effects: [...stop, { type: 'launch' }] };
  }
  return { state: { ...s, launches, phase: 'failed', reason }, effects: stop };
}

export function observe(s: StepState, seen: Seen, output: Output, now: number, limits: StepLimits): Result {
  const stay = (state: StepState = s): Result => ({ state, effects: [] });
  const done = (verdict: string): Result => ({
    state: { ...s, phase: 'done', verdict, invalidSince: undefined, blockedSince: undefined },
    effects: [{ type: 'release' }],
  });

  if (s.phase === 'blocked') {
    if (seen.kind !== s.blockedOn) return observe({ ...s, phase: 'running', blockedSince: undefined, blockedOn: undefined }, seen, output, now, limits);
    if (now - (s.blockedSince ?? now) > limits.blockedTimeoutSec * 1000) return lost(s, 'blocked and nobody answered', { ...limits, launches: 0 });
    if (s.blockerFor !== seen.statusMs) return { state: { ...s, blockerFor: seen.statusMs }, effects: [{ type: 'blocker' }] };
    return stay();
  }
  if (s.phase !== 'running') return stay();

  // The result file decides: a worker whose turn ended, or that exited, with a valid file is done.
  if ((seen.kind === 'turn_ended' || seen.kind === 'not_started' || seen.kind === 'exited') && output.ok) return done(output.verdict);

  if (seen.kind === 'gone') return lost(s, 'the terminal is gone', limits);
  if (seen.kind === 'exited') return lost(s, `the worker exited without a valid result (${output.ok ? '' : output.reason})`, limits);
  if (seen.kind === 'error') return lost(s, 'the agent reported an error', limits);
  if (seen.kind === 'blocked') {
    return { state: { ...s, phase: 'blocked', blockedSince: now, blockerFor: seen.statusMs, blockedOn: 'blocked' }, effects: [{ type: 'blocker' }] };
  }
  // An agent that stays silent waits for an answer that only a person can give.
  if (seen.kind === 'silent') {
    if (now - s.waitingSince < limits.silentSec * 1000) return stay();
    return { state: { ...s, phase: 'blocked', blockedSince: now, blockerFor: seen.statusMs, blockedOn: 'silent' }, effects: [{ type: 'blocker' }] };
  }
  if (now - s.launchedAt > limits.timeoutSec * 1000) return lost(s, 'the step timed out', limits);

  if (seen.kind === 'working') return stay(s.invalidSince === undefined ? s : { ...s, invalidSince: undefined });

  if (seen.kind === 'not_started') {
    if (now - s.waitingSince > limits.startupGraceSec * 1000) return lost(s, 'the worker never started its turn', limits);
    return stay();
  }

  // turn_ended without a valid result: look twice before acting on it.
  if (s.invalidSince === undefined) return stay({ ...s, invalidSince: now });
  if (now - s.invalidSince < limits.invalidDebounceSec * 1000) return stay();
  if (s.repairs < limits.repairs) return { state: s, effects: [{ type: 'repair', turn: seen.turn }] };
  return lost(s, `no valid result after a repair (${output.ok ? '' : output.reason})`, { ...limits, launches: 0 });
}
