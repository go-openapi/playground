<script lang="ts">
  import Consumer from './Consumer.svelte';
  import { provide } from './shared';

  let { name }: { name: string } = $props();
  provide({ get name() { return name; } });
</script>

<Consumer />
