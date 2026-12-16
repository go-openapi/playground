<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Severity } from '../core/types.js';
  import { isShown, severities, tally, visible, type DiagnosticRow, type Shown } from './diagnostics.js';

  // DiagnosticsDrawer lists the last run's diagnostics under the panes. The bar shows a count per
  // severity, and each count switches its severity on and off. The list is a listbox: the arrow
  // keys move the current row and focus stays on the list. The top edge resizes the drawer.

  let {
    rows,
    settled,
    onPick,
    onBrowse,
    shown = $bindable({}),
    open = $bindable(false),
    title = 'Diagnostics',
    row,
    tools,
  }: {
    /** Every diagnostic of the last run. The drawer filters and sorts them. */
    rows: DiagnosticRow[];
    /** True once a run has finished: picks "Nothing to report" over "Nothing run yet". */
    settled: boolean;
    /** Called on click, Enter and Space: reveal the row's location. */
    onPick: (row: DiagnosticRow) => void;
    /** Called when the arrow keys move to a row. Leave it out to move without revealing. */
    onBrowse?: (row: DiagnosticRow) => void;
    /** Which severities the list shows. */
    shown?: Shown;
    /** Errors open the drawer by themselves; warnings and hints do not. */
    open?: boolean;
    title?: string;
    /** Draws a row in place of the default severity, message, location and code. */
    row?: Snippet<[DiagnosticRow]>;
    /** Extra controls at the right end of the bar. */
    tools?: Snippet;
  } = $props();

  const id = $props.id();

  const counts = $derived(tally(rows));
  const sorted = $derived(visible(rows, shown));

  $effect(() => {
    if (counts.error > 0) {
      open = true;
    }
  });

  function toggleSeverity(severity: Severity) {
    shown = { ...shown, [severity]: !isShown(shown, severity) };
    at = -1;
  }

  // ---- height ---------------------------------------------------------------

  // In pixels: a reader sizes the drawer to hold a number of rows, and rows have a fixed height.
  const minHeight = 80;
  const defaultHeight = 200;
  let height = $state(defaultHeight);
  let dragging = $state(false);
  let drawer: HTMLElement | null = $state(null);

  function maxHeight(): number {
    const shell = drawer?.parentElement?.getBoundingClientRect().height ?? 0;

    return Math.max(minHeight, shell * 0.75);
  }

  function resize(to: number) {
    height = Math.max(minHeight, Math.min(to, maxHeight()));
  }

  function onGrabDown(event: PointerEvent) {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    dragging = true;
  }

  function onGrabMove(event: PointerEvent) {
    if (!dragging || !drawer) {
      return;
    }
    // Measured from the drawer's bottom edge, so the height follows the pointer even when it moves
    // faster than the frames.
    resize(drawer.getBoundingClientRect().bottom - event.clientY);
  }

  function onGrabUp(event: PointerEvent) {
    (event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId);
    dragging = false;
  }

  function onGrabKey(event: KeyboardEvent) {
    const step = event.shiftKey ? 96 : 24;
    switch (event.key) {
      case 'ArrowUp':
        resize(height + step);
        break;
      case 'ArrowDown':
        resize(height - step);
        break;
      case 'Home':
        resize(maxHeight());
        break;
      case 'End':
        resize(minHeight);
        break;
      case 'Enter':
      case ' ':
        resize(defaultHeight);
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  // ---- cursor ---------------------------------------------------------------

  // The index of the current row in sorted; -1 when none is.
  let at = $state(-1);
  let list: HTMLUListElement | null = $state(null);

  // A new run replaces the rows, so the old index points at an unrelated row.
  $effect(() => {
    void rows;
    at = -1;
  });

  function go(next: number): DiagnosticRow | undefined {
    if (!sorted.length) {
      return undefined;
    }
    at = Math.max(0, Math.min(next, sorted.length - 1));
    open = true;

    // The drawer is short: scroll the current row into view.
    queueMicrotask(() => {
      list?.querySelector<HTMLElement>('[data-at="true"]')?.scrollIntoView({ block: 'nearest' });
    });

    return sorted[at];
  }

  function browse(next: number) {
    const r = go(next);
    if (r) {
      onBrowse?.(r);
    }
  }

  function pick(index: number) {
    const r = go(index);
    if (r) {
      onPick(r);
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    switch (event.key) {
      case 'ArrowDown':
        browse(at + 1);
        break;
      case 'ArrowUp':
        browse(at - 1);
        break;
      case 'Home':
        browse(0);
        break;
      case 'End':
        browse(sorted.length - 1);
        break;
      case 'PageDown':
        browse(at + 10);
        break;
      case 'PageUp':
        browse(at - 10);
        break;
      case 'Enter':
      case ' ':
        if (at >= 0) {
          pick(at);
        }
        break;
      default:
        return;
    }
    event.preventDefault();
  }
</script>

<section
  class="drawer"
  class:open
  class:dragging
  bind:this={drawer}
  style={open ? `height: ${height}px` : undefined}
>
  {#if open}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div
      class="grab"
      role="separator"
      tabindex="0"
      aria-orientation="horizontal"
      aria-label="Resize the {title.toLowerCase()} pane"
      aria-valuenow={Math.round(height)}
      aria-valuemin={minHeight}
      onpointerdown={onGrabDown}
      onpointermove={onGrabMove}
      onpointerup={onGrabUp}
      onpointercancel={onGrabUp}
      ondblclick={() => resize(defaultHeight)}
      onkeydown={onGrabKey}
    ></div>
  {/if}

  <h2 class="bar">
    <button
      class="pg-btn-quiet toggle"
      aria-expanded={open}
      aria-controls="{id}-body"
      onclick={() => (open = !open)}
    >
      <span class="chevron" aria-hidden="true">{open ? '▾' : '▸'}</span>
      <span class="pg-label">{title}</span>
    </button>

    {#if rows.length === 0}
      <span class="pg-pill">{settled ? 'none' : '—'}</span>
    {:else}
      {#each severities as severity (severity)}
        {#if counts[severity] > 0}
          <button
            class="pg-pill pg-pill-{severity} chip"
            class:off={!isShown(shown, severity)}
            aria-pressed={isShown(shown, severity)}
            onclick={() => toggleSeverity(severity)}
            title="{isShown(shown, severity) ? 'Hide' : 'Show'} {severity}s"
          >{counts[severity]} {severity}{counts[severity] === 1 ? '' : 's'}</button>
        {/if}
      {/each}
    {/if}

    <span class="grow"></span>

    {#if open && at >= 0}
      <span class="pg-faint pos">{at + 1}/{sorted.length}</span>
    {/if}

    {#if tools}
      {@render tools()}
    {/if}
  </h2>

  {#if open}
    <div class="pg-scroll body" id="{id}-body">
      {#if sorted.length === 0}
        <p class="empty pg-muted">
          {#if rows.length > 0}
            All {rows.length} are hidden by the filter above.
          {:else if settled}
            Nothing to report.
          {:else}
            Nothing run yet.
          {/if}
        </p>
      {:else}
        <ul
          bind:this={list}
          role="listbox"
          tabindex="0"
          aria-label={title}
          aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
          onkeydown={onKeyDown}
          onfocus={() => { if (at < 0) browse(0); }}
        >
          {#each sorted as d, i (d.key ?? i)}
            <!-- The listbox handles the keys: with aria-activedescendant the options never take
                 focus. The a11y rule cannot see that. -->
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <li
              id="{id}-{i}"
              role="option"
              aria-selected={i === at}
              class="row"
              class:custom={row}
              class:at={i === at}
              data-at={i === at}
              onclick={() => pick(i)}
              title={d.location ? `Go to ${d.location}` : 'No location'}
            >
              {#if row}
                {@render row(d)}
              {:else}
                <span class="sev sev-{d.severity}">{d.severity}</span>
                <span class="msg">{d.message}</span>
                <span class="meta pg-mono pg-faint">
                  {#if d.location}<span>{d.location}</span>{/if}
                  {#if d.code}<span>{d.code}</span>{/if}
                </span>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
</section>

<style>
  .drawer {
    position: relative;
    display: flex;
    flex-direction: column;
    flex: none;
    border-top: 1px solid var(--pg-line);
    background: var(--pg-bg);
  }

  .drawer.open {
    min-height: 0;
  }

  /* The hit area is 7px tall around a 1px border. */
  .grab {
    position: absolute;
    top: -3px;
    left: 0;
    right: 0;
    height: 7px;
    cursor: row-resize;
    touch-action: none;
    z-index: 1;
  }

  .grab:hover,
  .drawer.dragging .grab {
    background: var(--pg-accent);
  }

  .drawer.dragging .body {
    pointer-events: none;
    user-select: none;
  }

  .bar {
    display: flex;
    align-items: center;
    gap: var(--pg-s2);
    height: var(--pg-tab-h);
    margin: 0;
    padding: 0 var(--pg-s2);
    background: var(--pg-bg-sunken);
    flex: none;
    font-size: inherit;
    font-weight: inherit;
  }

  .toggle {
    gap: var(--pg-s2);
  }

  .chip {
    border: 0;
    height: 1.25rem;
    cursor: pointer;
  }

  /* An off chip keeps its count and loses its colour, so it can be switched back on. */
  .chip.off {
    color: var(--pg-fg-faint);
    background: transparent;
    box-shadow: inset 0 0 0 1px var(--pg-line-strong);
  }

  .chevron {
    font-size: 10px;
    width: 0.75em;
  }

  .grow {
    flex: 1;
  }

  .pos {
    font-size: var(--pg-fs-xs);
    font-variant-numeric: tabular-nums;
    padding-right: var(--pg-s2);
  }

  .body {
    padding: var(--pg-s1) 0;
  }

  .empty {
    margin: 0;
    padding: var(--pg-s3);
    font-size: var(--pg-fs-sm);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  ul:focus-visible {
    outline: none;
  }

  .row {
    display: grid;
    grid-template-columns: 4.5rem 1fr auto;
    gap: var(--pg-s3);
    align-items: baseline;
    margin: 0;
    padding: var(--pg-s1) var(--pg-s3);
    font-size: var(--pg-fs-sm);
    cursor: pointer;
    border-left: 3px solid transparent;
  }

  .row.custom {
    display: block;
  }

  .row:hover {
    background: var(--pg-bg-hover);
  }

  /* The editors mark their active line the same way. */
  .row.at {
    background: var(--pg-accent-soft);
    border-left-color: var(--pg-accent);
  }

  .sev {
    font-size: var(--pg-fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .sev-error { color: var(--pg-error); }
  .sev-warning { color: var(--pg-warning); }
  .sev-info { color: var(--pg-info); }
  .sev-hint { color: var(--pg-hint); }

  .msg {
    min-width: 0;
  }

  .meta {
    display: flex;
    gap: var(--pg-s3);
    font-size: var(--pg-fs-xs);
    white-space: nowrap;
  }
</style>
