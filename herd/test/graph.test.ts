import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ancestors, findCycle, topoOrder } from '../src/graph.ts';

const nodes = [
  { id: 'review2', needs: ['fix'] },
  { id: 'build' },
  { id: 'review', needs: ['build'] },
  { id: 'fix', needs: ['review'] },
  { id: 'other' },
];

test('topoOrder keeps plan order except where a need comes later', () => {
  assert.deepEqual(topoOrder(nodes), ['build', 'review', 'fix', 'review2', 'other']);
});

test('ancestors are the needs of the needs', () => {
  const above = ancestors(nodes);
  assert.deepEqual([...above.get('review2')!].sort(), ['build', 'fix', 'review']);
  assert.deepEqual([...above.get('build')!], []);
});

test('findCycle', async (t) => {
  const rows: { name: string; nodes: { id: string; needs?: string[] }[]; want: string[] | null }[] = [
    { name: 'no cycle', nodes, want: null },
    { name: 'two steps', nodes: [{ id: 'a', needs: ['b'] }, { id: 'b', needs: ['a'] }], want: ['a', 'b'] },
    { name: 'a cycle below the first step', nodes: [{ id: 'a', needs: ['b'] }, { id: 'b', needs: ['c'] }, { id: 'c', needs: ['b'] }], want: ['b', 'c'] },
    { name: 'a need that no step has', nodes: [{ id: 'a', needs: ['ghost'] }], want: null },
  ];
  for (const row of rows) await t.test(row.name, () => assert.deepEqual(findCycle(row.nodes), row.want));
});
