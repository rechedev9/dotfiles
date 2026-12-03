// The result contract between herd and a worker: what herd appends to a brief,
// what it sends as a repair, and how it checks the result file.
import type { Verdicts } from './plan.ts';

export type Output = { ok: true; verdict: string } | { ok: false; reason: string };

export const taskLine = (briefPath: string): string =>
  `Read the file "${briefPath}" and do exactly what it says.`;

const verdictLines = (verdicts: Verdicts): string =>
  Object.entries(verdicts)
    .map(([name, definition]) => `  VERDICT: ${name}    (${definition})`)
    .join('\n');

// earlier: the brief and the result of the step whose worker this brief goes to.
export function renderBrief(brief: string, outputPath: string, verdicts: Verdicts, earlier?: { brief: string; output: string }): string {
  return [
    brief.trimEnd(),
    '',
    ...(earlier
      ? ['---', `Earlier work. This brief continues the work of the brief at ${earlier.brief}, whose result is at ${earlier.output}. If you did not do that work yourself, read both first.`, '']
      : []),
    '---',
    'Result contract. It was added by herd and it wins over anything above that conflicts with it.',
    `- Write your result to this file: ${outputPath}`,
    '- The first line of that file is exactly one of these verdicts, without the text in parentheses:',
    verdictLines(verdicts),
    '- Do not send messages to other terminals (no `hc send`) and do not start other agents.',
    '- When the file is written, stop.',
    '',
  ].join('\n');
}

export function repairText(briefPath: string, outputPath: string, verdicts: Verdicts): string {
  const allowed = Object.keys(verdicts).map((v) => `VERDICT: ${v}`).join(' | ');
  return `herd: the result file ${outputPath} is missing, or its first line is not one of: ${allowed}. Write it as the contract at the end of "${briefPath}" says, then stop.`;
}

export function checkOutput(text: string | null, verdicts: Verdicts): Output {
  if (text === null) return { ok: false, reason: 'result file is missing' };
  const first = text.replace(/^\uFEFF/, '').split('\n', 1)[0].replace(/\r$/, '');
  const match = /^VERDICT: ([a-z][a-z0-9_]*)$/.exec(first);
  if (!match) return { ok: false, reason: 'first line is not a verdict' };
  if (!Object.hasOwn(verdicts, match[1])) return { ok: false, reason: `verdict "${match[1]}" is not in the plan` };
  return { ok: true, verdict: match[1] };
}
