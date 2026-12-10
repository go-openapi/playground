import { Directory, File, PreopenDirectory, type Inode } from '@bjorn3/browser_wasi_shim';
import type { TreeFile, TreePayload } from '../core/types.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

type Content = string | Uint8Array;

// A tree of plain maps, built first and turned into Directory objects from the leaves up:
// Directory sets the parent link of its subdirectories only in its constructor.
type Draft = Map<string, Draft | Uint8Array>;

function draft(files: Iterable<[string, Content]>): Draft {
  const root: Draft = new Map();
  for (const [path, content] of files) {
    const parts = path.split('/').filter((p) => p !== '' && p !== '.');
    const isDir = path.endsWith('/');
    const name = isDir ? undefined : parts.pop();

    let dir = root;
    for (const part of parts) {
      let child = dir.get(part);
      if (!(child instanceof Map)) {
        child = new Map();
        dir.set(part, child);
      }
      dir = child;
    }
    if (name) {
      dir.set(name, typeof content === 'string' ? encoder.encode(content) : content);
    }
  }

  return root;
}

function build(d: Draft): Map<string, Inode> {
  const contents = new Map<string, Inode>();
  for (const [name, entry] of d) {
    contents.set(name, entry instanceof Map ? new Directory(build(entry)) : new File(entry));
  }

  return contents;
}

/**
 * dir returns a directory to mount in the guest at mount, holding files. Paths are relative and use
 * forward slashes; intermediate directories are created. A path ending in "/" creates an empty
 * directory, and its content is ignored. Strings are encoded as UTF-8.
 *
 *     dir('/work', [['spec.yaml', spec], ['out/', '']])
 *     dir('/tmp')
 */
export function dir(mount: string, files: Iterable<[path: string, content: Content]> = []): PreopenDirectory {
  return new PreopenDirectory(mount, build(draft(files)));
}

/**
 * readBack returns the files the guest left in a mounted directory, decoded as UTF-8.
 *
 * under picks a subdirectory, such as "out". paths lists the files to read, relative to under;
 * without it, readBack returns every file, sorted by path. A listed path that does not exist, or
 * names a directory, is skipped.
 */
export function readBack(from: PreopenDirectory, options: { under?: string; paths?: string[] } = {}): TreeFile[] {
  const start = lookup(from.dir, options.under ?? '');
  if (!(start instanceof Directory)) {
    return [];
  }

  if (options.paths) {
    return options.paths.flatMap((path) => {
      const entry = lookup(start, path);

      return entry instanceof File ? [{ path, text: decoder.decode(entry.data) }] : [];
    });
  }

  const files: TreeFile[] = [];
  walk(start, '', files);

  return files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

function lookup(from: Directory, path: string): Inode | undefined {
  let entry: Inode | undefined = from;
  for (const part of path.split('/').filter(Boolean)) {
    entry = entry instanceof Directory ? entry.contents.get(part) : undefined;
  }

  return entry;
}

function walk(d: Directory, prefix: string, into: TreeFile[]) {
  for (const [name, entry] of d.contents) {
    const path = prefix ? `${prefix}/${name}` : name;
    if (entry instanceof Directory) {
      walk(entry, path, into);
    } else if (entry instanceof File) {
      into.push({ path, text: decoder.decode(entry.data) });
    }
  }
}

/**
 * EncodedTree is the worker half of TreeSync. It keeps each file's UTF-8 bytes between runs, so a
 * rerun encodes only the files that changed.
 *
 * Call apply with each payload, then preopen to get a directory for the run. Each preopen copies the
 * bytes into new File objects (the shim's File constructor copies), so what a guest writes into the
 * tree does not reach the next run.
 */
export class EncodedTree {
  #bytes = new Map<string, Uint8Array>();

  apply(payload: TreePayload): void {
    if ('files' in payload) {
      this.#bytes.clear();
      for (const f of payload.files) {
        this.#bytes.set(f.path, encoder.encode(f.text));
      }

      return;
    }

    for (const path of payload.drop) {
      this.#bytes.delete(path);
    }
    for (const f of payload.patch) {
      this.#bytes.set(f.path, encoder.encode(f.text));
    }
  }

  get size(): number {
    return this.#bytes.size;
  }

  preopen(mount: string): PreopenDirectory {
    return dir(mount, this.#bytes);
  }
}
