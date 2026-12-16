import { describe, expect, it } from 'vitest';
import { isShown, tally, visible, type DiagnosticRow } from './diagnostics.js';
import { breakdown, memoryDetail } from './status.js';
import type { Cost } from '../core/types.js';

const cost: Cost = {
  compileMs: 1200,
  instantiateMs: 20,
  runMs: 400,
  wallMs: 1700,
  memoryBytes: 64 * 1024 * 1024,
  steps: [{ name: 'prepare', ms: 3 }],
};

describe('breakdown', () => {
  it('lists compile, host steps, instantiate, run, then start-up and the guest timings indented', () => {
    expect(breakdown(cost, { timings: [{ name: 'load', ms: 200 }, { name: 'run', ms: 150 }] }).split('\n')).toEqual([
      'fetch and compile 1s (once per visit)',
      'prepare 3ms',
      'instantiate 20ms',
      'run 400ms',
      '  start-up 50ms',
      '  load 200ms',
      '  run 150ms',
    ]);
  });

  it('leaves out a start-up under 1 ms', () => {
    const lines = breakdown(cost, { timings: [{ name: 'scan', ms: 399.5 }] }).split('\n');

    expect(lines.slice(-2)).toEqual(['run 400ms', '  scan 400ms']);
  });

  it('notes a compile already done, and works without a guest', () => {
    const lines = breakdown({ ...cost, compileMs: 0, steps: [] }).split('\n');

    expect(lines).toEqual(['fetch and compile: already done', 'instantiate 20ms', 'run 400ms']);
  });
});

describe('memoryDetail', () => {
  it('shows the peak alone without runtime stats', () => {
    expect(memoryDetail(cost, {})).toBe('peak linear memory 64 MB');
  });

  it('adds the Go runtime figures', () => {
    const text = memoryDetail(cost, { runtime: { sys: 2048, heapAlloc: 1024, totalAlloc: 4096, collections: 7 } });

    expect(text).toContain('still live              1 KB');
    expect(text).toContain('collections             7');
  });
});

describe('diagnostics', () => {
  const rows: DiagnosticRow[] = [
    { severity: 'hint', message: 'h1' },
    { severity: 'error', message: 'e1' },
    { severity: 'warning', message: 'w1' },
    { severity: 'error', message: 'e2' },
    { severity: 'info', message: 'i1' },
  ];

  it('counts each severity', () => {
    expect(tally(rows)).toEqual({ error: 2, warning: 1, info: 1, hint: 1 });
  });

  it('keeps the shown severities, errors first, info before hint, in their original order', () => {
    expect(visible(rows, { error: true, warning: false, info: true, hint: true }).map((r) => r.message))
      .toEqual(['e1', 'e2', 'i1', 'h1']);
  });

  it('shows a severity that Shown leaves out', () => {
    expect(isShown({ error: true }, 'info')).toBe(true);
    expect(isShown({ info: false }, 'info')).toBe(false);
    expect(visible(rows, { warning: false }).map((r) => r.message)).toEqual(['e1', 'e2', 'i1', 'h1']);
  });
});
