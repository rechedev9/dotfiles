import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classify } from '../src/classify.ts';
import type { Terminal } from '../src/classify.ts';

// Shapes copied from `hc get --json` (hc 0.1.22), cut to the fields herd reads.
const codexIdleAfterTurn = { address: 't2v', state: 'live', status: { app: 'codex', state: 'idle' }, status_ms: 1796299953419, turn: 1, exit_code: null, pid: 57024, parent: 't2n' };
const plainLive = { address: 't30', state: 'live', status: null, status_ms: null, turn: 0, exit_code: null, pid: 84109, parent: 't2n' };
const plainFinished = { ...plainLive, state: 'finished', exit_code: 0 };
const agent = (state: string, turn: number) => ({ ...codexIdleAfterTurn, status: { state }, turn });

test('classify', async (t) => {
  const rows: { name: string; terminal: unknown; baseline: number; agent?: boolean; want: string }[] = [
    { name: 'no such terminal', terminal: null, baseline: 0, want: 'gone' },
    { name: 'plain program, live', terminal: plainLive, baseline: 0, want: 'working' },
    { name: 'agent before its first status', terminal: plainLive, baseline: 0, agent: true, want: 'silent' },
    { name: 'agent that exited before its first status', terminal: plainFinished, baseline: 0, agent: true, want: 'exited' },
    { name: 'plain program, exited', terminal: plainFinished, baseline: 0, want: 'exited' },
    { name: 'agent working', terminal: agent('working', 0), baseline: 0, want: 'working' },
    { name: 'agent idle after its turn', terminal: codexIdleAfterTurn, baseline: 0, want: 'turn_ended' },
    { name: 'agent done after its turn', terminal: agent('done', 1), baseline: 0, want: 'turn_ended' },
    { name: 'agent idle before its first turn', terminal: agent('idle', 0), baseline: 0, want: 'not_started' },
    { name: 'agent idle, repair not started yet', terminal: agent('idle', 1), baseline: 1, want: 'not_started' },
    { name: 'agent idle after the repair turn', terminal: agent('idle', 2), baseline: 1, want: 'turn_ended' },
    { name: 'agent blocked', terminal: agent('blocked', 0), baseline: 0, want: 'blocked' },
    { name: 'agent error', terminal: agent('error', 1), baseline: 0, want: 'error' },
    { name: 'finished wins over a stale status', terminal: { ...agent('working', 0), state: 'finished' }, baseline: 0, want: 'exited' },
  ];
  for (const row of rows) {
    await t.test(row.name, () => assert.equal(classify(row.terminal as Terminal | null, row.baseline, row.agent).kind, row.want));
  }
});
