// Copies a playground build into the Hugo site's static tree. Node only.

import { cp, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { entryScript } from './config.js';

export type PackOptions = {
  /** The Vite build directory. Default 'dist'. */
  app?: string;
  /** The .wasm module to ship beside the app. */
  wasm: string;
  /** The pack directory under the site's static tree, such as hugo/themes/x-static/playground. */
  to: string;
  /** The .wasm file's name in the pack. Default: the name of wasm. */
  as?: string;
};

export type PackedFile = { path: string; bytes: number };

/**
 * pack replaces assets/ and the .wasm under to with the new build, and leaves every other file
 * there, such as a committed README.txt. Replacing assets/ whole drops the hashed chunks of
 * earlier builds.
 *
 * pack checks both inputs before it touches to, and rejects when either is missing: `vite build`
 * alone leaves the app without its .wasm, and that failure would only show in a browser.
 *
 * It returns the packed files with their sizes, assets first, in name order.
 */
export async function pack(options: PackOptions): Promise<PackedFile[]> {
  const { app = 'dist', wasm, to } = options;
  const name = options.as ?? basename(wasm);

  for (const path of [join(app, entryScript), wasm]) {
    try {
      await stat(path);
    } catch {
      throw new Error(`missing ${path}: build the app and the .wasm before packing`);
    }
  }

  await rm(join(to, 'assets'), { recursive: true, force: true });
  await rm(join(to, name), { force: true });
  await mkdir(to, { recursive: true });
  await cp(join(app, 'assets'), join(to, 'assets'), { recursive: true });
  await cp(wasm, join(to, name));

  const files: PackedFile[] = [];
  for (const entry of (await readdir(join(to, 'assets'), { recursive: true, withFileTypes: true }))) {
    if (entry.isFile()) {
      const full = join(entry.parentPath, entry.name);
      files.push({ path: full.slice(to.length + 1).replaceAll('\\', '/'), bytes: (await stat(full)).size });
    }
  }
  files.sort((a, b) => a.path.localeCompare(b.path));
  files.push({ path: name, bytes: (await stat(join(to, name))).size });

  return files;
}
