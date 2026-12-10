<script lang="ts">
  import type { Snippet } from 'svelte';

  // Notice is a strip under the toolbar for a remark about what the reader just opened. It never
  // carries a failure: show errors in the status bar or the diagnostics. tone="advice" is for a
  // next step the reader should take, on a warning background. Pass ondismiss to add a × button.

  let {
    tone = 'info',
    ondismiss,
    children,
  }: {
    tone?: 'info' | 'advice';
    ondismiss?: () => void;
    children: Snippet;
  } = $props();
</script>

<p class="notice" class:advice={tone === 'advice'}>
  <span>{@render children()}</span>
  {#if ondismiss}
    <button class="pg-btn-quiet dismiss" onclick={ondismiss} aria-label="Dismiss">×</button>
  {/if}
</p>

<style>
  .notice {
    display: flex;
    align-items: center;
    gap: var(--pg-s2);
    flex: none;
    margin: 0;
    padding: var(--pg-s2) var(--pg-s3);
    font-size: var(--pg-fs-sm);
    color: var(--pg-fg-muted);
    background: var(--pg-bg-inset);
    border-bottom: 1px solid var(--pg-line);
  }

  .advice {
    color: var(--pg-fg);
    background: var(--pg-warning-soft);
  }

  .dismiss {
    margin-left: auto;
    width: 1.5rem;
    padding: 0;
    justify-content: center;
    font-size: var(--pg-fs-lg);
    line-height: 1;
  }
</style>
