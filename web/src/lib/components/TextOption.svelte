<script lang="ts">
  // TextOption is a one-line text option: the label on the left, the input filling the rest.
  // value follows each keystroke; onchange fires once the reader commits, on Enter or blur.

  let {
    label,
    value = $bindable(''),
    help,
    title,
    placeholder,
    mono = false,
    disabled = false,
    onchange,
  }: {
    label: string;
    value?: string;
    help?: string;
    title?: string;
    placeholder?: string;
    /** Use the monospace font, for flags and paths. */
    mono?: boolean;
    disabled?: boolean;
    onchange?: (value: string) => void;
  } = $props();
</script>

<label class="field" {title}>
  <span class="name">{label}</span>
  <input type="text" class:pg-mono={mono} bind:value {placeholder} {disabled} onchange={() => onchange?.(value)} />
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

  input {
    flex: 1;
    min-width: 0;
  }

  small {
    flex-basis: 100%;
    font-size: var(--pg-fs-xs);
  }
</style>
