<script lang="ts">
  import { untrack, type ComponentProps } from 'svelte';
  import { unifiedMergeView } from '@codemirror/merge';
  import Editor from '../Editor.svelte';

  // DiffEditor is an Editor that shows text as a unified diff against original: deleted lines in
  // red above the added ones, and long unchanged runs folded. original is read once: to compare
  // another pair, remount it, for example inside {#key}.

  let {
    original,
    extensions = [],
    ...rest
  }: ComponentProps<typeof Editor> & {
    /** The text before the change. */
    original: string;
  } = $props();

  const merge = untrack(() =>
    unifiedMergeView({ original, mergeControls: false, collapseUnchanged: { margin: 3, minSize: 6 } }));
</script>

<Editor {...rest} extensions={[...extensions, merge]} />
