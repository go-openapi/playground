<script lang="ts">
  import { use } from './shared.js';

  const value = use();
</script>

<span class="consumer">{value.name}</span>
