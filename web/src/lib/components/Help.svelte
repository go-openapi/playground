<script lang="ts">
  import type { Snippet } from 'svelte';

  // Help is a "?" button that opens a dialog: what the playground does, and what the keys do. The
  // app writes the text. A native <dialog> with showModal() gives the focus trap, Escape and the
  // backdrop. Inside the text, use h3, p.prose, p.privacy, table with kbd, and code.

  let {
    title,
    open = $bindable(false),
    children,
  }: {
    /** The dialog's heading. */
    title: string;
    /** True while the dialog is shown. Set it to open or close the dialog. */
    open?: boolean;
    children: Snippet;
  } = $props();

  let dialog: HTMLDialogElement | null = $state(null);

  $effect(() => {
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  });
</script>

<button
  class="pg-btn-quiet mark"
  onclick={() => (open = true)}
  aria-label="About the playground"
  title="About the playground"
>?</button>

<dialog bind:this={dialog} class="sheet" onclose={() => (open = false)}>
  <header>
    <h2>{title}</h2>
    <button class="pg-btn-quiet" onclick={() => (open = false)} aria-label="Close">×</button>
  </header>
  <div class="body">
    {@render children()}
  </div>
</dialog>

<style>
  .mark {
    width: 1.85rem;
    padding: 0;
    justify-content: center;
    font-size: var(--pg-fs-lg);
  }

  /* The dialog sits inside .pg-root, so the tokens and the theme apply. A host page rule on an
     element (h2, td, kbd) still applies to every property not stated here, so each rule states its
     colours. */
  .sheet {
    width: min(42rem, 92vw);
    max-height: 85vh;
    padding: 0;
    color: var(--pg-fg);
    background: var(--pg-bg-raised);
    border: 1px solid var(--pg-line-strong);
    border-radius: var(--pg-r3);
    box-shadow: var(--pg-shadow-2);
  }

  .sheet::backdrop {
    background: #0008;
  }

  header {
    display: flex;
    align-items: center;
    padding: var(--pg-s3) var(--pg-s4);
    border-bottom: 1px solid var(--pg-line);
  }

  h2 {
    flex: 1;
    font-size: var(--pg-fs-lg);
    color: var(--pg-fg);
  }

  .body :global(h3) {
    margin: var(--pg-s5) 0 var(--pg-s2);
    font-size: var(--pg-fs-md);
    color: var(--pg-fg);
  }

  .body {
    padding: var(--pg-s4);
    overflow: auto;
    max-height: calc(85vh - 3.5rem);
  }

  /* Full-strength text: the reader opened the dialog to read it. */
  .body :global(.prose) {
    font-size: var(--pg-fs-sm);
    line-height: 1.55;
    color: var(--pg-fg);
  }

  .body :global(code) {
    padding: 0 2px;
    color: var(--pg-fg);
    background: var(--pg-bg-inset);
    border-radius: var(--pg-r1);
  }

  .body :global(.privacy) {
    margin-top: var(--pg-s4);
    padding: var(--pg-s3);
    font-size: var(--pg-fs-sm);
    color: var(--pg-fg);
    background: var(--pg-accent-soft);
    border-radius: var(--pg-r2);
  }

  .body :global(table) {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--pg-fs-sm);
  }

  .body :global(td) {
    padding: var(--pg-s1) var(--pg-s2) var(--pg-s1) 0;
    vertical-align: baseline;
    color: var(--pg-fg);
  }

  .body :global(td:first-child) {
    white-space: nowrap;
    width: 1%;
  }

  /* Key caps. The colour is stated because a doc-site kbd rule sets a light one for its dark theme. */
  .body :global(kbd) {
    display: inline-block;
    padding: 0 4px;
    font-family: var(--pg-font-mono);
    font-size: var(--pg-fs-xs);
    font-weight: 600;
    color: var(--pg-fg);
    background: var(--pg-bg-inset);
    border: 1px solid var(--pg-line-strong);
    border-bottom-width: 2px;
    border-radius: var(--pg-r1);
    box-shadow: none;
    text-align: center;
    line-height: 1.5;
    top: 0;
  }
</style>
