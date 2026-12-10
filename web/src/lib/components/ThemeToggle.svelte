<script lang="ts">
  import type { ThemeStore } from '../svelte/theme.svelte.js';

  // ThemeToggle cycles the reader's choice: auto, light, dark. It draws nothing on a page that sets
  // its own mode (theme.followsSite), where the playground follows the page.

  let { theme }: { theme: ThemeStore } = $props();

  const glyph = $derived(theme.choice === 'auto' ? '◐' : theme.choice === 'light' ? '☀' : '☾');
  const title = $derived(
    theme.choice === 'auto'
      ? `Theme: follows your system (${theme.resolved})`
      : `Theme: ${theme.choice}`,
  );
</script>

{#if !theme.followsSite}
  <button class="pg-btn-quiet" onclick={() => theme.cycle()} title={title} aria-label={title}>
    <span aria-hidden="true">{glyph}</span>
  </button>
{/if}

<style>
  button {
    /* ◐, ☀ and ☾ differ in width. A fixed width keeps the toolbar from shifting when the glyph changes. */
    width: 1.85rem;
    padding: 0;
    justify-content: center;
    font-size: var(--pg-fs-lg);
  }
</style>
