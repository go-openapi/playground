<script lang="ts" module>
  /** One entry of a ChoiceOption. A plain string is both value and label. */
  export type Choice = string | { value: string; label: string };
</script>

<script lang="ts">
  // ChoiceOption is a select option, laid out like TextOption.

  let {
    label,
    choices,
    value = $bindable(''),
    help,
    title,
    disabled = false,
    onchange,
  }: {
    label: string;
    choices: Choice[];
    value?: string;
    help?: string;
    title?: string;
    disabled?: boolean;
    onchange?: (value: string) => void;
  } = $props();

  const entries = $derived(choices.map((c) => (typeof c === 'string' ? { value: c, label: c } : c)));
</script>

<label class="field" {title}>
  <span class="name">{label}</span>
  <select bind:value {disabled} onchange={() => onchange?.(value)}>
    {#each entries as c (c.value)}<option value={c.value}>{c.label}</option>{/each}
  </select>
  {#if help}<small class="pg-muted">{help}</small>{/if}
</label>

<style>
  .field {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--pg-s1) var(--pg-s2);
  }

  .name {
    flex: none;
    min-width: 6.5rem;
  }

  select {
    flex: 1;
    min-width: 0;
  }

  small {
    flex-basis: 100%;
    font-size: var(--pg-fs-xs);
  }
</style>
