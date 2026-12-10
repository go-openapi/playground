import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isBaseEnvelope } from './envelope.js';

// The Go tests in envelope/ write these files; see envelope_test.go.
const golden = fileURLToPath(new URL('../../../../testdata/envelope/', import.meta.url));

function read(name: string): unknown {
  return JSON.parse(readFileSync(golden + name, 'utf8'));
}

describe('golden envelopes from the Go package', () => {
  const names = readdirSync(golden).filter((n) => n.endsWith('.json'));

  it('finds the files', () => {
    expect(names).toEqual(expect.arrayContaining(['both.json', 'embedded.json', 'empty.json', 'runtime.json', 'timings.json']));
  });

  it.each(names)('%s is a BaseEnvelope', (name) => {
    expect(isBaseEnvelope(read(name))).toBe(true);
  });

  it('reads the field names Go writes', () => {
    expect(read('both.json')).toEqual({
      runtime: { sys: 33554432, heapAlloc: 4194304, totalAlloc: 16777216, collections: 3 },
      timings: [{ name: 'load', ms: 12.5 }, { name: 'run', ms: 0.042 }],
    });
  });

  it('keeps an app field beside the shared ones', () => {
    const value = read('embedded.json') as { spec?: unknown };
    expect(value.spec).toEqual({ swagger: '2.0' });
  });
});

describe('isBaseEnvelope', () => {
  it.each([
    ['null', null],
    ['an array', []],
    ['a string', 'x'],
    ['runtime with a missing field', { runtime: { sys: 1, heapAlloc: 1, totalAlloc: 1 } }],
    ['timings that are not an array', { timings: { name: 'load', ms: 1 } }],
    ['a timing without ms', { timings: [{ name: 'load' }] }],
  ])('rejects %s', (_, value) => {
    expect(isBaseEnvelope(value)).toBe(false);
  });
});
