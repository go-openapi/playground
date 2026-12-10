// Checks the published form of the library: svelte-package output, loaded the way an app's tools
// load node_modules. Node resolves a relative import only by its exact file name, so an import
// written without its extension works under Vite and fails under Node and Vitest.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const web = fileURLToPath(new URL('..', import.meta.url));
let out: string;

// Under web/node_modules, so the output resolves the package's dependencies as an installed copy does.
beforeAll(async () => {
  const cache = join(web, 'node_modules', '.cache');
  await mkdir(cache, { recursive: true });
  out = join(await mkdtemp(join(cache, 'pg-package-')), 'dist');
  execFileSync(join(web, 'node_modules', '.bin', 'svelte-package'), ['-i', 'src/lib', '-o', out], { cwd: web, stdio: 'pipe' });
}, 60_000);

afterAll(() => rm(dirname(out), { recursive: true, force: true }));

// The relative specifiers of import and export statements, dynamic imports included.
const specifiers = (code: string) =>
  [...code.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);

describe('the package', () => {
  it('names the exact file in every relative import', async () => {
    const files = (await readdir(out, { recursive: true }))
      .filter((f) => /\.(js|svelte)$/.test(f) && !/\.test\./.test(f));
    expect(files.length).toBeGreaterThan(20);

    const broken: string[] = [];
    for (const f of files) {
      for (const spec of specifiers(await readFile(join(out, f), 'utf8'))) {
        if (!existsSync(resolve(out, dirname(f), spec))) {
          broken.push(`${f}: ${spec}`);
        }
      }
    }

    expect(broken).toEqual([]);
  });

  // /svelte and /components hold .svelte files and runes, which only a Svelte-aware loader reads.
  it.each(['core', 'worker', 'vite'])('loads /%s in plain Node', (sub) => {
    const keys = execFileSync(
      process.execPath,
      ['--input-type=module', '-e', `const m = await import(${JSON.stringify(join(out, sub, 'index.js'))}); console.log(Object.keys(m).length)`],
      { cwd: web, encoding: 'utf8' },
    );

    expect(Number(keys)).toBeGreaterThan(0);
  });
});
