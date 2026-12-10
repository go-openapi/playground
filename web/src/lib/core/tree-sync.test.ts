import { describe, expect, it } from 'vitest';
import { TreeSync } from './tree-sync.js';

const f = (path: string, text: string) => ({ path, text });

describe('TreeSync', () => {
  it('sends the whole tree first', () => {
    const sync = new TreeSync();

    expect(sync.delta([f('a.go', '1'), f('b.go', '2')])).toEqual({ files: [f('a.go', '1'), f('b.go', '2')] });
  });

  it('then sends only added and changed files, and dropped paths', () => {
    const sync = new TreeSync();
    sync.delta([f('a.go', '1'), f('b.go', '2'), f('c.go', '3')]);

    expect(sync.delta([f('a.go', '1'), f('b.go', 'two'), f('d.go', '4')])).toEqual({
      patch: [f('b.go', 'two'), f('d.go', '4')],
      drop: ['c.go'],
    });
  });

  it('sends an empty patch when nothing changed', () => {
    const sync = new TreeSync();
    sync.delta([f('a.go', '1')]);

    expect(sync.delta([f('a.go', '1')])).toEqual({ patch: [], drop: [] });
  });

  it('compares against the previous send, not the first', () => {
    const sync = new TreeSync();
    sync.delta([f('a.go', '1')]);
    sync.delta([f('a.go', '2')]);

    expect(sync.delta([f('a.go', '2')])).toEqual({ patch: [], drop: [] });
  });

  it('sends the whole tree again after forget', () => {
    const sync = new TreeSync();
    sync.delta([f('a.go', '1')]);
    sync.forget();

    expect(sync.delta([f('a.go', '1')])).toEqual({ files: [f('a.go', '1')] });
  });

  it('treats an empty first tree as sent', () => {
    const sync = new TreeSync();
    sync.delta([]);

    expect(sync.delta([f('a.go', '1')])).toEqual({ patch: [f('a.go', '1')], drop: [] });
  });
});
