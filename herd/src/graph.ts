// The dependency graph that `needs` draws between steps. Pure.

export type Node = { id: string; needs?: string[] };

// The ids on one cycle, or null. Ids that `needs` names but no step has are ignored here.
export function findCycle(nodes: Node[]): string[] | null {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const state = new Map<string, 'open' | 'closed'>();
  const path: string[] = [];
  const visit = (id: string): string[] | null => {
    if (state.get(id) === 'closed') return null;
    if (state.get(id) === 'open') return path.slice(path.indexOf(id));
    state.set(id, 'open');
    path.push(id);
    for (const need of byId.get(id)?.needs ?? []) {
      if (!byId.has(need)) continue;
      const cycle = visit(need);
      if (cycle) return cycle;
    }
    path.pop();
    state.set(id, 'closed');
    return null;
  };
  for (const n of nodes) {
    const cycle = visit(n.id);
    if (cycle) return cycle;
  }
  return null;
}

// Every step a step needs, directly or through others. For a graph without cycles.
export function ancestors(nodes: Node[]): Map<string, Set<string>> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = new Map<string, Set<string>>();
  const of = (id: string): Set<string> => {
    const known = out.get(id);
    if (known) return known;
    const set = new Set<string>();
    out.set(id, set);
    for (const need of byId.get(id)?.needs ?? []) {
      if (!byId.has(need)) continue;
      set.add(need);
      for (const a of of(need)) set.add(a);
    }
    return set;
  };
  for (const n of nodes) of(n.id);
  return out;
}

// Plan order, moved only as far as needed to put each step after the steps it needs.
export function topoOrder(nodes: Node[]): string[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const order: string[] = [];
  const visit = (id: string): void => {
    if (seen.has(id) || !byId.has(id)) return;
    seen.add(id);
    for (const need of byId.get(id)?.needs ?? []) visit(need);
    order.push(id);
  };
  for (const n of nodes) visit(n.id);
  return order;
}
