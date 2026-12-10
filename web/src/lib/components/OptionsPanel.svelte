<script lang="ts">
  import type { Snippet } from 'svelte';

  // OptionsPanel lays out OptionGroup sections in a grid of columns, at least 13rem wide each.
  // Content under the grid, such as a command line or a note, goes in after and spans every column.

  let {
    label = 'Options',
    children,
    after,
  }: {
    /** The panel's accessible name. */
    label?: string;
    /** The groups. */
    children: Snippet;
    /** Drawn under the grid, full width. */
    after?: Snippet;
  } = $props();
</script>

<aside class="panel pg-scroll" aria-label={label}>
  <div class="groups">
    {@render children()}
  </div>
  {#if after}
    <div class="after">
      {@render after()}
    </div>
  {/if}
</aside>

<style>
  .panel {
    flex: none;
    max-height: 32%;
    padding: var(--pg-s2) var(--pg-s3);
    border-bottom: 1px solid var(--pg-line);
    background: var(--pg-bg-sunken);
    font-size: var(--pg-fs-sm);
  }

  .groups {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
    gap: var(--pg-s2) var(--pg-s4);
  }

  .after {
    display: flex;
    flex-direction: column;
    gap: var(--pg-s2);
    margin-top: var(--pg-s2);
  }
</style>
