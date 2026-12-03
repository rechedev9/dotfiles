#!/usr/bin/env node
// A stand-in worker for runs against a real hc: it follows the brief's result
// contract the way an agent would, with no model.
//   fake-worker.mjs <mode> <seconds> "<task line>"
//   modes: ok | issues | none (exit without a result) | garbage (a first line that is not a verdict) | hang
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const [mode, seconds, task] = process.argv.slice(2);
const brief = /^Read the file "(.+)" and do exactly what it says\.$/.exec(task ?? '')?.[1];
if (!brief) {
  console.error('fake-worker: no task line');
  process.exit(2);
}
const output = /^- Write your result to this file: (.+)$/m.exec(readFileSync(brief, 'utf8'))?.[1];
console.log(`fake-worker: mode=${mode} brief=${brief}`);
await new Promise((r) => setTimeout(r, Number(seconds) * 1000));
if (mode === 'hang') await new Promise(() => {});
if (mode !== 'none') {
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, mode === 'garbage' ? 'all good, trust me\n' : `VERDICT: ${mode}\n\nwritten by the fake worker\n`);
}
