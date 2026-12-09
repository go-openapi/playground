<script lang="ts">
  import type { MountProps } from '../../src/lib/svelte/mount';

  let { wasmUrl, dataset }: MountProps = $props();
</script>

<p class="probe">{wasmUrl ?? 'none'}|{dataset.example ?? ''}</p>
