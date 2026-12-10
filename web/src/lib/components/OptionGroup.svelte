<script lang="ts">
  import type { Snippet } from 'svelte';

  // OptionGroup is one column of an OptionsPanel: a titled stack of fields.

  let { title, children }: { title: string; children: Snippet } = $props();
</script>

<fieldset>
  <legend class="pg-label">{title}</legend>
  {@render children()}
</fieldset>

<style>
  fieldset {
    display: flex;
    flex-direction: column;
    gap: var(--pg-s1);
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }

  legend {
    padding: 0;
    margin-bottom: var(--pg-s1);
  }
</style>
