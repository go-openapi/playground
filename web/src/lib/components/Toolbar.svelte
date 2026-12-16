<script lang="ts">
  import type { Snippet } from 'svelte';

  // Toolbar is the bar across the top: the brand, an optional tagline, then the app's controls.
  // start holds controls next to the brand, such as a group of actions; end holds those pushed to
  // the right, such as Options, Help, ThemeToggle and Run.
  //
  // When the controls do not fit beside the brand, the bar grows a second row: first the end
  // controls drop below, then they wrap among themselves. The brand never wraps.
  //
  // For a toggle button, add class="pg-on" while it is on. For a row of joined buttons, wrap them
  // in an element with class="pg-segmented".

  let {
    brand,
    tag,
    start,
    end,
  }: {
    brand: string;
    /** A short line under the brand, hidden when the bar is narrower than 40rem. */
    tag?: string;
    start?: Snippet;
    end?: Snippet;
  } = $props();
</script>

<header class="bar">
  <hgroup class="title">
    <h1 class="brand">{brand}</h1>
    {#if tag}<p class="pg-faint tag">{tag}</p>{/if}
  </hgroup>

  {#if start}<div class="start">{@render start()}</div>{/if}

  {#if end}<div class="end">{@render end()}</div>{/if}
</header>

<style>
  .bar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--pg-s1) var(--pg-s2);
    flex: none;
    min-height: var(--pg-bar-h);
    padding: var(--pg-s1) var(--pg-s3);
    background: var(--pg-bg-sunken);
    border-bottom: 1px solid var(--pg-line);
    container-type: inline-size;
  }

  .title {
    display: flex;
    flex-direction: column;
    flex: none;
    margin: 0 var(--pg-s3) 0 0;
    line-height: 1.15;
    white-space: nowrap;
  }

  .brand {
    margin: 0;
    font-size: var(--pg-fs-md);
    font-weight: 650;
    letter-spacing: -0.01em;
    color: var(--pg-fg);
  }

  .tag {
    margin: 0;
    font-size: var(--pg-fs-xs);
  }

  .start,
  .end {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--pg-s1) var(--pg-s2);
  }

  .end {
    justify-content: flex-end;
    margin-left: auto;
  }

  @container (width < 40rem) {
    .tag {
      display: none;
    }
  }
</style>
