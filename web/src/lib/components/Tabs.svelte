<script lang="ts">
  import type { Snippet } from 'svelte';

  // A tablist, after the WAI-ARIA tabs pattern: one tab in the tab order, arrow keys move and
  // select, Home and End jump to the ends. idPrefix keeps the ids apart when two playgrounds share a
  // page. end draws controls at the right of the bar, outside the tablist: a format switch, a
  // document picker, Copy.

  export type Tab = { id: string; label: string; badge?: string };

  let {
    tabs,
    active = $bindable(),
    label,
    idPrefix,
    end,
  }: {
    tabs: Tab[];
    active: string;
    label: string;
    idPrefix: string;
    end?: Snippet;
  } = $props();

  let buttons: HTMLButtonElement[] = $state([]);

  function focusTab(index: number) {
    const wrapped = (index + tabs.length) % tabs.length;
    active = tabs[wrapped].id;
    buttons[wrapped]?.focus();
  }

  function onKeyDown(event: KeyboardEvent, index: number) {
    switch (event.key) {
      case 'ArrowRight':
        focusTab(index + 1);
        break;
      case 'ArrowLeft':
        focusTab(index - 1);
        break;
      case 'Home':
        focusTab(0);
        break;
      case 'End':
        focusTab(tabs.length - 1);
        break;
      default:
        return;
    }
    event.preventDefault();
  }
</script>

<div class="tabs">
  <div class="list" role="tablist" aria-label={label}>
    {#each tabs as tab, i (tab.id)}
      <button
        bind:this={buttons[i]}
        role="tab"
        id="{idPrefix}-tab-{tab.id}"
        class="tab"
        class:active={active === tab.id}
        aria-selected={active === tab.id}
        aria-controls="{idPrefix}-panel-{tab.id}"
        tabindex={active === tab.id ? 0 : -1}
        onclick={() => (active = tab.id)}
        onkeydown={(e) => onKeyDown(e, i)}
      >
        {tab.label}
        {#if tab.badge}
          <span class="badge">{tab.badge}</span>
        {/if}
      </button>
    {/each}
  </div>
  {#if end}
    <div class="end">{@render end()}</div>
  {/if}
</div>

<style>
  .tabs {
    display: flex;
    align-items: stretch;
    gap: var(--pg-s2);
    height: var(--pg-tab-h);
    padding: 0 var(--pg-s2);
    background: var(--pg-bg-sunken);
    border-bottom: 1px solid var(--pg-line);
    flex: none;
  }

  .list {
    display: flex;
    align-items: stretch;
    gap: var(--pg-s1);
    flex: 1;
    min-width: 0;
  }

  .end {
    display: flex;
    align-items: center;
    gap: var(--pg-s1);
    flex: none;
  }

  .tab {
    height: auto;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--pg-fg-muted);
    font-size: var(--pg-fs-sm);
    padding: 0 var(--pg-s3);
    /* A transparent border until selected, so the label does not move when it gets one. */
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
  }

  .tab:hover {
    color: var(--pg-fg);
    background: transparent;
  }

  .tab.active {
    color: var(--pg-fg);
    border-bottom-color: var(--pg-accent);
    font-weight: 600;
  }

  .badge {
    font-size: var(--pg-fs-xs);
    font-variant-numeric: tabular-nums;
    color: var(--pg-fg-muted);
    background: var(--pg-bg-inset);
    border-radius: 999px;
    padding: 0 var(--pg-s2);
  }
</style>
