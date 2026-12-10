<script lang="ts">
  // Examples is a toolbar button that opens a list of examples to load: bundled examples, presets or
  // recipes. Entries with a group get a heading when the group changes, so sort them by group. The
  // list closes on a pick or on a click outside it.

  export type ExampleEntry = { id: string; label: string; group?: string; description?: string };

  let {
    entries,
    current,
    onOpen,
    button = 'Examples',
    title = 'Load an example',
    align = 'right',
  }: {
    entries: ExampleEntry[];
    /** The id of the loaded entry, ticked in the list; null when the reader's own input is loaded. */
    current: string | null;
    onOpen: (id: string) => void;
    /** The button's text: "Examples", "Presets". */
    button?: string;
    /** The button's tooltip. */
    title?: string;
    /** Which edge of the button the list lines up with: right for a button at the right of the toolbar. */
    align?: 'left' | 'right';
  } = $props();

  const id = $props.id();
  let openList = $state(false);
  let wrap: HTMLDivElement | null = $state(null);

  // Scroll the open list so the current entry sits a third of the way down.
  function reveal(el: HTMLElement) {
    const list = el.closest('ul');
    if (list) {
      list.scrollTop = (el.parentElement?.offsetTop ?? 0) - list.clientHeight / 3;
    }
  }
</script>

<div class="wrap" bind:this={wrap}>
  <button
    class="pg-btn-quiet trigger"
    aria-expanded={openList}
    aria-controls="{id}-list"
    onclick={() => (openList = !openList)}
    {title}
  >
    <span aria-hidden="true">{openList ? '▾' : '▸'}</span>
    {button}
  </button>

  {#if openList}
    <ul id="{id}-list" class="list" class:left={align === 'left'}>
      {#each entries as entry, i (entry.id)}
        {#if entry.group && entry.group !== entries[i - 1]?.group}
          <li class="group pg-label">{entry.group}</li>
        {/if}
        <li>
          <button
            class="item"
            class:on={entry.id === current}
            {@attach (el) => { if (entry.id === current) reveal(el); }}
            aria-current={entry.id === current ? 'true' : undefined}
            onclick={() => { onOpen(entry.id); openList = false; }}
          >
            <span class="title">
              <span class="tick" aria-hidden="true">{entry.id === current ? '✓' : ''}</span>
              {entry.label}
            </span>
            {#if entry.description}<span class="blurb pg-faint">{entry.description}</span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<svelte:window onclick={(e) => {
  if (openList && wrap && !wrap.contains(e.target as Node)) {
    openList = false;
  }
}} />

<style>
  .wrap {
    position: relative;
  }

  .trigger {
    gap: var(--pg-s1);
  }

  .list {
    position: absolute;
    top: calc(100% + var(--pg-s1));
    /* align="right" (default): the list opens leftwards from a button at the right of the toolbar. */
    right: 0;
    z-index: 10;
    width: min(26rem, 80vw);
    margin: 0;
    padding: var(--pg-s1);
    list-style: none;
    background: var(--pg-bg-raised);
    border: 1px solid var(--pg-line-strong);
    border-radius: var(--pg-r3);
    box-shadow: var(--pg-shadow-2);
    max-height: min(32rem, 70vh);
    overflow-y: auto;
  }

  .list.left {
    right: auto;
    left: 0;
  }

  .group {
    padding: var(--pg-s3) var(--pg-s3) var(--pg-s1);
  }

  .item {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 1px;
    width: 100%;
    height: auto;
    padding: var(--pg-s2) var(--pg-s3);
    text-align: left;
    background: transparent;
    border: 0;
    border-radius: var(--pg-r2);
    white-space: normal;
  }

  .item:hover {
    background: var(--pg-bg-hover);
  }

  .item.on {
    background: var(--pg-accent-soft);
  }

  .title {
    display: flex;
    align-items: baseline;
    gap: var(--pg-s1);
    font-weight: 600;
  }

  /* Reserved whether or not it is filled, so the titles line up and the list does not shuffle
     sideways as the loaded example changes. */
  .tick {
    width: 0.8em;
    color: var(--pg-accent);
  }

  .blurb {
    padding-left: calc(0.8em + var(--pg-s1));
    font-size: var(--pg-fs-xs);
    line-height: 1.4;
  }
</style>
