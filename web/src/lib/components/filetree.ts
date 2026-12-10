// filetree turns a flat list of paths into rows for FileTree. A run of directories with one child
// each collapses into one row ("vendor/github.com/go-openapi/swag"), which keeps a vendored module
// of 1,500 files readable.

import type { Severity } from '../core/types.js';

export type TreeNode = {
  /** What to show. A collapsed chain shows as "github.com/go-openapi/swag". */
  name: string;
  /** Full path: the file's own, or the directory prefix ending in "/". */
  path: string;
  dir: boolean;
  children: TreeNode[];
};

type Building = {
  name: string;
  dirs: Map<string, Building>;
  files: string[];
};

function emptyDir(name: string): Building {
  return { name, dirs: new Map(), files: [] };
}

/** build returns the tree of paths: directories before files, each sorted by name. */
export function build(paths: string[]): TreeNode[] {
  const root = emptyDir('');

  for (const path of paths) {
    const parts = path.split('/').filter(Boolean);
    const file = parts.pop();
    if (!file) {
      continue;
    }

    let at = root;
    for (const part of parts) {
      let next = at.dirs.get(part);
      if (!next) {
        next = emptyDir(part);
        at.dirs.set(part, next);
      }
      at = next;
    }
    at.files.push(file);
  }

  return childrenOf(root, '');
}

function childrenOf(node: Building, prefix: string): TreeNode[] {
  const dirs = [...node.dirs.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((child) => collapse(child, prefix));

  const files = [...node.files]
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ name, path: prefix + name, dir: false, children: [] }));

  return [...dirs, ...files];
}

// collapse joins a chain of directories that each hold one directory and no file into one row.
function collapse(node: Building, prefix: string): TreeNode {
  let name = node.name;
  let at = node;
  while (at.files.length === 0 && at.dirs.size === 1) {
    const only = [...at.dirs.values()][0];
    name += '/' + only.name;
    at = only;
  }

  const path = prefix + name + '/';

  return { name, path, dir: true, children: childrenOf(at, path) };
}

/**
 * flatten returns the visible rows in display order: a directory's children appear only when open
 * returns true for its path. FileTree renders these rows and moves through them with the arrow keys.
 */
export function flatten(
  nodes: TreeNode[],
  open: (path: string) => boolean,
  depth = 0,
): Array<{ node: TreeNode; depth: number }> {
  const rows: Array<{ node: TreeNode; depth: number }> = [];
  for (const node of nodes) {
    rows.push({ node, depth });
    if (node.dir && open(node.path)) {
      rows.push(...flatten(node.children, open, depth + 1));
    }
  }

  return rows;
}

/** pathsToOpen returns the directories that must be open for file to be visible, root first. */
export function pathsToOpen(nodes: TreeNode[], file: string): string[] {
  const opened: string[] = [];

  const walk = (list: TreeNode[]): boolean => {
    for (const node of list) {
      if (!node.dir) {
        if (node.path === file) {
          return true;
        }
        continue;
      }
      if (file.startsWith(node.path) && walk(node.children)) {
        opened.push(node.path);

        return true;
      }
    }

    return false;
  };

  walk(nodes);

  return opened.reverse();
}

/**
 * worstByFile returns the worst severity reported against each file, for FileTree's marks. Entries
 * without a file are skipped.
 */
export function worstByFile(entries: Iterable<{ file?: string; severity: Severity }>): Map<string, Severity> {
  const rank: Record<Severity, number> = { error: 0, warning: 1, hint: 2 };
  const worst = new Map<string, Severity>();
  for (const { file, severity } of entries) {
    if (!file) {
      continue;
    }
    const held = worst.get(file);
    if (!held || rank[severity] < rank[held]) {
      worst.set(file, severity);
    }
  }

  return worst;
}
