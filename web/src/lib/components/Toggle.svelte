<script lang="ts">
  // Toggle is a checkbox option. help shows as a small line under the label; title as a tooltip.

  let {
    label,
    checked = $bindable(false),
    help,
    title,
    disabled = false,
    onchange,
  }: {
    label: string;
    checked?: boolean;
    help?: string;
    title?: string;
    disabled?: boolean;
    /** Called after checked changes from the page. */
    onchange?: (checked: boolean) => void;
  } = $props();
</script>

<label class="toggle" {title}>
  <input type="checkbox" bind:checked {disabled} onchange={() => onchange?.(checked)} />
  <span>
    {label}
    {#if help}<small class="pg-muted">{help}</small>{/if}
  </span>
</label>

<style>
  .toggle {
    display: flex;
    align-items: baseline;
    gap: var(--pg-s2);
  }

  small {
    display: block;
    font-size: var(--pg-fs-xs);
  }
</style>
