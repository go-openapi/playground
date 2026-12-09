<script lang="ts">
  import { isBaseEnvelope } from '@go-openapi/playground/core';

  // A placeholder until /worker lands: it shows where the .wasm is expected and checks a sample
  // envelope with the library's guard, so the demo build exercises the alias to the sources.
  let { wasmUrl }: { wasmUrl: string } = $props();

  const sample = { timings: [{ name: 'list', ms: 0.1 }] };
</script>

<main>
  <h1>echoplay</h1>
  <p>Module: <code>{wasmUrl}</code></p>
  <p>Sample envelope accepted: {isBaseEnvelope(sample)}</p>
</main>
