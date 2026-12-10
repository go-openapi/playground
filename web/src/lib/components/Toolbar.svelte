<script lang="ts">
  import type { Snippet } from 'svelte';

  // Toolbar is the bar across the top: the brand, an optional tagline, then the app's controls.
  // start holds controls next to the brand, such as a group of actions; end holds those pushed to
  // the right, such as Options, Help, ThemeToggle and Run.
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
    /** A short line under the brand, hidden on narrow screens. */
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

  <span class="grow"></span>

  {#if end}{@render end()}{/if}
</header>

<style>
  .bar {
    display: flex;
    align-items: center;
    gap: var(--pg-s2);
    flex: none;
    height: var(--pg-bar-h);
    padding: 0 var(--pg-s3);
    background: var(--pg-bg-sunken);
    border-bottom: 1px solid var(--pg-line);
  }

  .title {
    display: flex;
    flex-direction: column;
    margin: 0;
    line-height: 1.15;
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

  .start {
    display: flex;
    align-items: center;
    gap: var(--pg-s2);
    margin-left: var(--pg-s3);
  }

  .grow {
    flex: 1;
  }

  @media (width < 40rem) {
    .tag {
      display: none;
    }
  }
</style>
