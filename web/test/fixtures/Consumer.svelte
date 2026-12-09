<script lang="ts">
  import { use } from './shared';

  const value = use();
</script>

<span class="consumer">{value.name}</span>
