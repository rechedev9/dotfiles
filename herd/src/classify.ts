// Reads one `hc get --json` answer as what herd needs to know about a worker.

export type Terminal = {
  address: string;
  state: 'live' | 'finished';
  status: { state: string } | null;
  status_ms: number | null;
  turn: number;
  exit_code: number | null;
  pid?: number | null;
  parent?: string | null;
};

export type Seen = {
  kind: 'working' | 'turn_ended' | 'not_started' | 'silent' | 'blocked' | 'error' | 'exited' | 'gone';
  turn: number;
  statusMs: number | null;
};

// baselineTurn is the turn counter when herd last gave the worker something to do.
// agent says that the program reports a status to hc (see isAgent).
export function classify(t: Terminal | null, baselineTurn: number, agent = false): Seen {
  if (t === null) return { kind: 'gone', turn: baselineTurn, statusMs: null };
  const base = { turn: t.turn, statusMs: t.status_ms };
  if (t.state === 'finished') return { kind: 'exited', ...base };
  // A plain program reports no status and works until it exits. An agent reports within seconds,
  // unless it shows a dialog before its session starts (Codex and its folder trust question).
  if (t.status === null) return { kind: agent ? 'silent' : 'working', ...base };
  switch (t.status.state) {
    case 'working':
      return { kind: 'working', ...base };
    case 'blocked':
      return { kind: 'blocked', ...base };
    case 'error':
      return { kind: 'error', ...base };
    default:
      // idle and done both mean that no turn is running.
      return { kind: t.turn > baselineTurn ? 'turn_ended' : 'not_started', ...base };
  }
}
