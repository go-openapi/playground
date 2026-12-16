// Tooltip text for StatusBar, kept out of the component so the tests can read it.

import type { BaseEnvelope, Timing } from '../core/envelope.js';
import { humanBytes, humanDuration } from '../core/format.js';
import type { Cost } from '../core/types.js';

/**
 * breakdown splits the run's wall clock into its steps, one per line: compile, the app's host
 * steps, instantiate, run, then the guest's own timings indented under run. When the guest reports
 * timings, a start-up line comes first: the part of run they do not cover.
 */
export function breakdown(cost: Cost, guest?: BaseEnvelope | null): string {
  const lines = [
    cost.compileMs > 0
      ? `fetch and compile ${humanDuration(cost.compileMs)} (once per visit)`
      : 'fetch and compile: already done',
    ...cost.steps.map((s) => `${s.name} ${humanDuration(s.ms)}`),
    `instantiate ${humanDuration(cost.instantiateMs)}`,
    `run ${humanDuration(cost.runMs)}`,
    ...guestLines(cost.runMs, guest?.timings ?? []),
  ];

  return lines.join('\n');
}

// guestLines lists the guest's own timings under run, after a start-up line for the part of run they
// do not cover: the Go runtime starting, flag parsing, writing the envelope. Rounding makes a few
// milliseconds of difference meaningless, so start-up shows only from 1 ms.
function guestLines(runMs: number, timings: readonly Timing[]): string[] {
  if (!timings.length) {
    return [];
  }
  const rest = runMs - timings.reduce((sum, t) => sum + t.ms, 0);
  const startup = rest >= 1 ? [`  start-up ${humanDuration(rest)}`] : [];

  return [...startup, ...timings.map((t) => `  ${t.name} ${humanDuration(t.ms)}`)];
}

/**
 * memoryDetail lists the guest's linear memory, then the Go runtime's figures when the envelope
 * carries them. A live heap close to sys means the guest holds its memory; a total far above it,
 * with many collections, means it allocates and drops a lot.
 */
export function memoryDetail(cost: Cost, guest?: BaseEnvelope | null): string {
  const peak = `peak linear memory ${humanBytes(cost.memoryBytes)}`;
  const r = guest?.runtime;
  if (!r) {
    return peak;
  }

  return [
    peak,
    '',
    'Go runtime, after the run:',
    `  obtained from the host  ${humanBytes(r.sys)}`,
    `  still live              ${humanBytes(r.heapAlloc)}`,
    `  allocated in total      ${humanBytes(r.totalAlloc)}`,
    `  collections             ${r.collections}`,
  ].join('\n');
}
