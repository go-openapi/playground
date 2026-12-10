import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { assetName, playgroundConfig } from './config.js';
import { pack } from './pack.js';

describe('playgroundConfig', () => {
  it('builds with a relative base, fixed entry names, es2022 and ES workers', () => {
    const c = playgroundConfig({ port: 5174 });

    expect(c.base).toBe('./');
    expect(c.server).toEqual({ port: 5174, open: false });
    expect(c.build?.target).toBe('es2022');
    expect(c.build?.rolldownOptions?.output).toMatchObject({ entryFileNames: 'assets/playground.js' });
    expect(c.build?.chunkSizeWarningLimit).toBeUndefined();
    expect(c.worker?.format).toBe('es');
  });

  it('passes fsAllow, the chunk limit and the plugins through', () => {
    const plugin = { name: 'p' };
    const c = playgroundConfig({ port: 1, fsAllow: ['../../..'], chunkSizeWarningLimit: 1600, plugins: [plugin] });

    expect(c.server?.fs?.allow).toEqual(['../../..']);
    expect(c.build?.chunkSizeWarningLimit).toBe(1600);
    expect(c.plugins).toEqual([plugin]);
  });

  it('names only the entry stylesheet', () => {
    expect(assetName({ names: ['index.css'] })).toBe('assets/playground.css');
    expect(assetName({ names: ['swagger-ui.css'] })).toBe('assets/[name]-[hash][extname]');
    expect(assetName({})).toBe('assets/[name]-[hash][extname]');
  });
});

describe('pack', () => {
  let root: string;
  const at = (...p: string[]) => join(root, ...p);

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'pg-pack-'));
    await mkdir(at('dist', 'assets'), { recursive: true });
    await writeFile(at('dist', 'assets', 'playground.js'), 'js');
    await writeFile(at('dist', 'assets', 'worker-abc.js'), 'worker');
    await writeFile(at('dist', 'index.html'), '<html>');
    await writeFile(at('app.wasm'), 'wasm!');
    await mkdir(at('site', 'assets'), { recursive: true });
    await writeFile(at('site', 'README.txt'), 'kept');
    await writeFile(at('site', 'assets', 'worker-old.js'), 'stale');
    await writeFile(at('site', 'old.wasm'), 'other');
  });

  afterEach(() => rm(root, { recursive: true, force: true }));

  it('replaces assets and the wasm, keeps the other files, and lists the pack', async () => {
    const files = await pack({ app: at('dist'), wasm: at('app.wasm'), to: at('site') });

    expect(files).toEqual([
      { path: 'assets/playground.js', bytes: 2 },
      { path: 'assets/worker-abc.js', bytes: 6 },
      { path: 'app.wasm', bytes: 5 },
    ]);
    expect((await readdir(at('site'))).sort()).toEqual(['README.txt', 'app.wasm', 'assets', 'old.wasm']);
    expect(await readFile(at('site', 'README.txt'), 'utf8')).toBe('kept');
    expect(await readdir(at('site', 'assets'))).not.toContain('worker-old.js');
  });

  it('renames the wasm with as', async () => {
    const files = await pack({ app: at('dist'), wasm: at('app.wasm'), to: at('site'), as: 'old.wasm' });

    expect(files.at(-1)).toEqual({ path: 'old.wasm', bytes: 5 });
    expect(await readFile(at('site', 'old.wasm'), 'utf8')).toBe('wasm!');
  });

  it('creates the target directory', async () => {
    await pack({ app: at('dist'), wasm: at('app.wasm'), to: at('new', 'playground') });

    expect((await readdir(at('new', 'playground'))).sort()).toEqual(['app.wasm', 'assets']);
  });

  it('rejects a missing input and leaves the target alone', async () => {
    await expect(pack({ app: at('dist'), wasm: at('none.wasm'), to: at('site') })).rejects.toThrow(/missing .*none\.wasm/);
    await expect(pack({ app: at('nodist'), wasm: at('app.wasm'), to: at('site') })).rejects.toThrow(/missing .*playground\.js/);
    expect(await readdir(at('site', 'assets'))).toEqual(['worker-old.js']);
  });
});
