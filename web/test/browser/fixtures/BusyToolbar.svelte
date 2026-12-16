<script lang="ts">
  import { Toolbar } from '@go-openapi/playground/components';

  // go-swagger's toolbar: a long brand and tag, six actions at the start, six controls at the end.
  const actions = ['Validate', 'Server', 'Client', 'CLI', 'Models', 'Spec'];
</script>

<div class="pg-root">
  <Toolbar brand="go-swagger playground" tag="a WASI build of go-swagger">
    {#snippet start()}
      <div class="pg-segmented">
        {#each actions as a (a)}<button class="pg-btn" class:pg-on={a === 'Server'}>{a}</button>{/each}
      </div>
    {/snippet}
    {#snippet end()}
      <button class="pg-btn">Presets ▾</button>
      <button class="pg-btn">Share</button>
      <button class="pg-btn">Options</button>
      <button class="pg-btn">?</button>
      <button class="pg-btn">◐</button>
      <button class="pg-btn-primary">Run</button>
    {/snippet}
  </Toolbar>
</div>
