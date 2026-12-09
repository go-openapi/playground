<script lang="ts">
  import { onDestroy } from 'svelte';
  import { humanBytes, humanDuration, type TreeFile } from '@go-openapi/playground/core';
  import { WasiSession, type MountProps } from '@go-openapi/playground/svelte';
  import type { EchoEnvelope, EchoRequest } from './echo';

  // The bench for the library: a WasiSession driven by hand. Edit a file or the flags and echoplay
  // runs again 700 ms later.
  let { wasmUrl }: MountProps = $props();

  let files = $state<TreeFile[]>([
    { path: 'main.go', text: 'package main\n\nfunc main() {}\n' },
    { path: 'pkg/notes.txt', text: 'edit me' },
  ]);
  let flags = $state('');
  let runs = $state(0);

  const session = new WasiSession<EchoRequest, EchoEnvelope>({
    spawn: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
    request: () => ({
      wasm: wasmUrl ?? new URL('echoplay.wasm', location.href).href,
      files,
      flags: flags.split(/\s+/).filter(Boolean),
    }),
    keepResultOnError: true,
    onReply: () => { runs++; },
  });

  $effect(() => session.run());
  onDestroy(() => session.dispose());

  const edited = () => session.schedule();
  const progress = $derived(session.progress);
  const cost = $derived(session.cost);
</script>

<main>
  <h1>echoplay</h1>
  <p>
    Module: <code>{wasmUrl}</code> · runs: {runs} ·
    {#if progress}
      {progress.phase}{progress.received !== undefined ? ` ${humanBytes(progress.received)}` : ''}
    {:else}
      idle
    {/if}
  </p>

  <label>Flags <input bind:value={flags} oninput={edited} placeholder="-fail, -truncate, -sleep 2s, -alloc 64" /></label>

  {#each files as file (file.path)}
    <label>{file.path}<textarea bind:value={file.text} oninput={edited} rows="4"></textarea></label>
  {/each}

  {#if cost}
    <p>
      compile {humanDuration(cost.compileMs)} · instantiate {humanDuration(cost.instantiateMs)} ·
      run {humanDuration(cost.runMs)} · wall {humanDuration(cost.wallMs)} · memory {humanBytes(cost.memoryBytes)}
      {#each cost.steps as step}· {step.name} {humanDuration(step.ms)}{/each}
    </p>
  {/if}

  {#if session.error}
    <p class="error">{session.error}</p>
  {/if}

  {#if session.result}
    <pre>{JSON.stringify(session.result, null, 2)}</pre>
  {/if}
</main>

<style>
  main { font-family: system-ui, sans-serif; max-width: 60rem; margin: 0 auto; }
  label { display: block; margin: 0.5rem 0; }
  input, textarea { display: block; width: 100%; font-family: ui-monospace, monospace; }
  .error { color: #b00020; }
  pre { background: #f4f4f4; padding: 0.5rem; overflow: auto; }
</style>
