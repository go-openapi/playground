import { Directory, File } from '@bjorn3/browser_wasi_shim';
import { describe, expect, it } from 'vitest';
import { EncodedTree, dir, readBack } from './fs.js';

const f = (path: string, text: string) => ({ path, text });

describe('dir', () => {
  it('builds nested directories with their parent links', () => {
    const d = dir('/src', [['a/b/c.go', 'package c'], ['a/d.go', 'package a'], ['e.go', '']]);
    const a = d.dir.contents.get('a') as Directory;
    const b = a.contents.get('b') as Directory;

    expect(d.prestat_name).toBe('/src');
    expect(b).toBeInstanceOf(Directory);
    expect(b.parent_ino()).toBe(a.ino);
    expect(a.parent_ino()).toBe(d.dir.ino);
    expect(new TextDecoder().decode((b.contents.get('c.go') as File).data)).toBe('package c');
  });

  it('accepts bytes and skips an empty path', () => {
    const d = dir('/w', [['bin', new Uint8Array([1, 2])], ['', 'x']]);

    expect([...d.dir.contents.keys()]).toEqual(['bin']);
    expect((d.dir.contents.get('bin') as File).data).toEqual(new Uint8Array([1, 2]));
  });

  it('creates an empty directory for a path ending in a slash', () => {
    const d = dir('/w', [['./out/gen/', 'ignored']]);
    const out = d.dir.contents.get('out') as Directory;

    expect((out.contents.get('gen') as Directory).contents.size).toBe(0);
  });

  it('mounts an empty directory by default', () => {
    expect(dir('/tmp').dir.contents.size).toBe(0);
  });
});

describe('readBack', () => {
  const tree = () => dir('/work', [['spec.yaml', 's'], ['out/models/pet.go', 'pet'], ['out/main.go', 'main']]);

  it('returns every file, sorted', () => {
    expect(readBack(tree())).toEqual([f('out/main.go', 'main'), f('out/models/pet.go', 'pet'), f('spec.yaml', 's')]);
  });

  it('starts under a subdirectory', () => {
    expect(readBack(tree(), { under: 'out' })).toEqual([f('main.go', 'main'), f('models/pet.go', 'pet')]);
  });

  it('reads the listed paths only, skipping missing ones and directories', () => {
    expect(readBack(tree(), { under: 'out', paths: ['models/pet.go', 'gone.go', 'models'] }))
      .toEqual([f('models/pet.go', 'pet')]);
  });

  it('returns nothing for a missing subdirectory', () => {
    expect(readBack(tree(), { under: 'nope' })).toEqual([]);
  });
});

describe('EncodedTree', () => {
  it('applies a whole tree, then patches and drops', () => {
    const t = new EncodedTree();
    t.apply({ files: [f('a.go', '1'), f('b.go', '2')] });
    t.apply({ patch: [f('b.go', 'two'), f('c.go', '3')], drop: ['a.go'] });

    expect(readBack(t.preopen('/src'))).toEqual([f('b.go', 'two'), f('c.go', '3')]);
  });

  it('forgets everything on a whole tree', () => {
    const t = new EncodedTree();
    t.apply({ files: [f('a.go', '1')] });
    t.apply({ files: [f('b.go', '2')] });

    expect(t.size).toBe(1);
  });

  it('gives each run its own copy of the bytes', () => {
    const t = new EncodedTree();
    t.apply({ files: [f('a.go', 'abc')] });
    const first = t.preopen('/src');
    (first.dir.contents.get('a.go') as File).data[0] = 0x78;

    expect(readBack(t.preopen('/src'))).toEqual([f('a.go', 'abc')]);
  });
});
