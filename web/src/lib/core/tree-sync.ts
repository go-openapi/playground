import type { TreeFile, TreePayload } from './types.js';

/**
 * TreeSync tracks which files the worker already holds, so a rerun sends only what changed.
 *
 * The first call to delta returns the whole tree. Later calls return the files added or changed
 * since the previous call, and the paths that are gone. The worker side applies them with
 * EncodedTree, which keeps each file's UTF-8 bytes between runs.
 *
 * Call forget after a failed run: the worker may have died before applying the last payload, so
 * the next delta must send the whole tree again.
 */
export class TreeSync {
  #sent = new Map<string, string>();
  #primed = false;

  delta(files: TreeFile[]): TreePayload {
    if (!this.#primed) {
      this.#remember(files);
      this.#primed = true;

      return { files };
    }

    const patch = files.filter((f) => this.#sent.get(f.path) !== f.text);
    const present = new Set(files.map((f) => f.path));
    const drop = [...this.#sent.keys()].filter((p) => !present.has(p));
    this.#remember(files);

    return { patch, drop };
  }

  forget(): void {
    this.#sent.clear();
    this.#primed = false;
  }

  #remember(files: TreeFile[]) {
    this.#sent = new Map(files.map((f) => [f.path, f.text]));
  }
}
