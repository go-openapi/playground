<script lang="ts">
  import type { Severity } from '../core/types.js';
  import { build, flatten, pathsToOpen } from './filetree.js';

  // FileTree lists paths as a tree. The arrow keys move (Right opens a directory, Left closes it),
  // Enter or a click picks a file, and marks put a severity dot beside a file. Directories start
  // open, except those folded returns true for, and those holding selected always open.

  let {
    paths,
    selected,
    marks = new Map(),
    folded = () => false,
    label = 'Files',
    onPick,
  }: {
    paths: string[];
    /** The path of the file shown; its row is drawn as current. */
    selected: string;
    /** The worst severity per path: see worstByFile. */
    marks?: Map<string, Severity>;
    /** Returns true for a top-level directory to start closed, such as "vendor/". */
    folded?: (dir: string) => boolean;
    /** The tree's accessible name. */
    label?: string;
    onPick: (path: string) => void;
  } = $props();

  const id = $props.id();
  const tree = $derived(build(paths));

  let open = $state(new Set<string>());
  let touched = $state(false);

  // Until the reader opens or closes a directory, open every top-level directory that is not
  // folded, and the path to the selected file.
  const opened = $derived.by(() => {
    if (touched) {
      return open;
    }
    const initial = new Set<string>();
    for (const node of tree) {
      if (node.dir && !folded(node.path)) {
        initial.add(node.path);
      }
    }
    for (const path of pathsToOpen(tree, selected)) {
      initial.add(path);
    }

    return initial;
  });

  const rows = $derived(flatten(tree, (path) => opened.has(path)));

  let at = $state(0);
  let list: HTMLUListElement | null = $state(null);

  function toggle(path: string) {
    // Copy opened before setting touched: once touched is set, opened returns open, which is still
    // empty on the first toggle.
    const next = new Set(opened);
    touched = true;
    if (next.has(path)) {
      next.delete(path);
    } else {
      next.add(path);
    }
    open = next;
  }

  function activate(index: number) {
    const row = rows[index];
    if (!row) {
      return;
    }
    if (row.node.dir) {
      toggle(row.node.path);

      return;
    }
    onPick(row.node.path);
  }

  function move(next: number) {
    at = Math.max(0, Math.min(next, rows.length - 1));
    queueMicrotask(() => {
      list?.querySelector<HTMLElement>('[data-at="true"]')?.scrollIntoView({ block: 'nearest' });
    });
  }

  function onKeyDown(event: KeyboardEvent) {
    const row = rows[at];
    switch (event.key) {
      case 'ArrowDown':
        move(at + 1);
        break;
      case 'ArrowUp':
        move(at - 1);
        break;
      case 'Home':
        move(0);
        break;
      case 'End':
        move(rows.length - 1);
        break;
      case 'PageDown':
        move(at + 12);
        break;
      case 'PageUp':
        move(at - 12);
        break;
      case 'ArrowRight':
        if (row?.node.dir && !opened.has(row.node.path)) {
          toggle(row.node.path);
        } else {
          move(at + 1);
        }
        break;
      case 'ArrowLeft':
        if (row?.node.dir && opened.has(row.node.path)) {
          toggle(row.node.path);
        } else {
          move(at - 1);
        }
        break;
      case 'Enter':
      case ' ':
        activate(at);
        break;
      default:
        return;
    }
    event.preventDefault();
  }
</script>

<!--
  The tree takes the keys and points at the current row with aria-activedescendant. No row takes
  focus, so the browser does not scroll on each step.
-->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<ul
  bind:this={list}
  class="pg-scroll tree"
  role="tree"
  tabindex="0"
  aria-label={label}
  aria-activedescendant={rows[at] ? `${id}-row-${at}` : undefined}
  onkeydown={onKeyDown}
>
  {#each rows as row, i (row.node.path)}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <li
      id="{id}-row-{i}"
      role="treeitem"
      aria-selected={row.node.path === selected}
      aria-expanded={row.node.dir ? opened.has(row.node.path) : undefined}
      class="row"
      class:at={i === at}
      class:current={row.node.path === selected}
      class:dir={row.node.dir}
      data-at={i === at}
      style="--depth: {row.depth}"
      onclick={() => { at = i; activate(i); }}
      title={row.node.path}
    >
      <span class="twist" aria-hidden="true">{row.node.dir ? (opened.has(row.node.path) ? '▾' : '▸') : ''}</span>
      <span class="name">{row.node.name}</span>
      {#if !row.node.dir && marks.get(row.node.path)}
        <span class="dot dot-{marks.get(row.node.path)}" aria-hidden="true"></span>
      {/if}
    </li>
  {/each}
</ul>

<style>
  .tree {
    margin: 0;
    padding: var(--pg-s1) 0;
    list-style: none;
    background: var(--pg-bg);
  }

  .tree:focus-visible {
    outline: none;
  }

  .row {
    display: flex;
    align-items: center;
    gap: var(--pg-s1);
    padding: 1px var(--pg-s2) 1px calc(var(--pg-s2) + var(--depth) * 0.85rem);
    font-family: var(--pg-font-mono);
    font-size: var(--pg-fs-sm);
    white-space: nowrap;
    cursor: pointer;
    border-left: 3px solid transparent;
  }

  .row:hover {
    background: var(--pg-bg-hover);
  }

  .row.dir .name {
    color: var(--pg-fg-muted);
  }

  .row.current .name {
    font-weight: 600;
  }

  /* Same vocabulary as everywhere else: the accent wash and bar mean "this is the one". */
  .row.at {
    background: var(--pg-accent-soft);
    border-left-color: var(--pg-accent);
  }

  .twist {
    width: 0.75em;
    font-size: 10px;
    color: var(--pg-fg-faint);
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    margin-left: auto;
    flex: none;
  }

  .dot-error { background: var(--pg-error); }
  .dot-warning { background: var(--pg-warning); }
  .dot-info { background: var(--pg-info); }
  .dot-hint { background: var(--pg-hint); }
</style>
