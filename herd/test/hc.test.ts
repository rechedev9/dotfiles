// The real hc client against a stand-in `hc` program that records its arguments.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { HcError, realHc } from '../src/hc.ts';
import { tempHome } from './helpers.ts';

// Run through node, so the stand-in starts the same way on Windows, where a script with a shebang cannot.
function standIn(): { bin: string; args: string[]; calls: () => string[][] } {
  const dir = tempHome();
  const script = join(dir, 'hc.cjs');
  const log = join(dir, 'calls.jsonl');
  writeFileSync(
    script,
    `const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(args) + '\\n');
const out = {
  run: { address: 't9', state: 'live' },
  ls: { terminals: [{ address: 't1' }, { address: 't2' }] },
  templates: { templates: [{ name: 'reviewer', description: 'a reviewer', command: 'codex --no-daemon --yolo' }] },
  get: { address: args[1], state: 'live', status: null, status_ms: null, turn: 0, exit_code: null },
};
if (args[0] === 'get' && args[1] === 'nope') {
  console.error(JSON.stringify({ error: { kind: 'not_found', message: 'no terminal "nope"', hint: '' } }));
  process.exit(3);
}
if (args[0] === 'send' && args[2] === 'busy' && args[1] === '--json') {
  console.error(JSON.stringify({ error: { kind: 'blocked', message: 'terminal is blocked', hint: '' } }));
  process.exit(9);
}
if (args[0] === 'read') console.log('the screen');
else console.log(JSON.stringify(out[args[0]] ?? {}));
`,
  );
  writeFileSync(log, '');
  return { bin: process.execPath, args: [script], calls: () => readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) };
}

test('run passes every argument as written, after --', async () => {
  const { bin, args, calls } = standIn();
  const nasty = 'Read "a b" $(rm -rf x) `y`\nsecond line; --name evil';
  const got = await realHc(bin, args).run({ name: 'r1-a', cwd: '/repo dir', labels: { 'herd.run': 'r1', 'herd.step': 'a' }, argv: ['codex', '--no-daemon', nasty] });
  assert.deepEqual(got, { address: 't9' });
  assert.deepEqual(calls(), [['run', '--bg', '--json', '--no-notify', '--name', 'r1-a', '--cwd', '/repo dir', '--label', 'herd.run=r1', '--label', 'herd.step=a', '--', 'codex', '--no-daemon', nasty]]);
});

test('the other calls', async () => {
  const { bin, args, calls } = standIn();
  const hc = realHc(bin, args);
  assert.equal((await hc.get('t5'))?.address, 't5');
  assert.equal(await hc.get('nope'), null);
  await hc.wait('t5', 7);
  await hc.send('t5', 'herd r1 final status=ok summary=/x');
  assert.equal(await hc.read('t5', 80), 'the screen\n');
  await hc.kill('t5');
  await hc.rm('t5');
  assert.deepEqual(await hc.list({ 'herd.run': 'r1' }), ['t1', 't2']);
  assert.deepEqual(await hc.templates(), [{ name: 'reviewer', command: 'codex --no-daemon --yolo' }]);
  assert.deepEqual(calls(), [
    ['get', 't5', '--json'],
    ['get', 'nope', '--json'],
    ['wait', 't5', '--json', '--timeout', '7'],
    ['send', '--json', 't5', 'herd r1 final status=ok summary=/x'],
    ['read', '--lines', '80', 't5'],
    ['kill', 't5', '--json'],
    ['rm', 't5', '--json'],
    ['ls', '--json', '--label', 'herd.run=r1'],
    ['templates', '--json'],
  ]);
});

test('a refused send is an error with the kind hc gave', async () => {
  const { bin, args } = standIn();
  await assert.rejects(realHc(bin, args).send('t5', 'x').then(() => realHc(bin, args).send('busy', 'x')), (e: unknown) => e instanceof HcError && e.kind === 'blocked' && e.exit === 9);
});
