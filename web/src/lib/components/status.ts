// Tooltip text for StatusBar, kept out of the component so the tests can read it.

import type { BaseEnvelope } from '../core/envelope.js';
import { humanBytes, humanDuration } from '../core/format.js';
import type { Cost } from '../core/types.js';

/**
 * breakdown splits the run's wall clock into its steps, one per line: compile, the app's host
 * steps, instantiate, run, then the guest's own timings indented under run.
 */
export function breakdown(cost: Cost, guest?: BaseEnvelope | null): string {
  const lines = [
    cost.compileMs > 0
      ? `fetch and compile ${humanDuration(cost.compileMs)} (once per visit)`
      : 'fetch and compile: already done',
    ...cost.steps.map((s) => `${s.name} ${humanDuration(s.ms)}`),
    `instantiate ${humanDuration(cost.instantiateMs)}`,
    `run ${humanDuration(cost.runMs)}`,
    ...(guest?.timings ?? []).map((t) => `  ${t.name} ${humanDuration(t.ms)}`),
  ];

  return lines.join('\n');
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
