<script lang="ts">
  import { untrack } from 'svelte';
  import {
    RunLoop, humanBytes, humanDuration,
    type Cost, type Progress, type Reply, type TreeFile,
  } from '@go-openapi/playground/core';
  import type { EchoEnvelope, EchoRequest } from './echo';

  // The bench for the library while the Svelte layer does not exist yet: a RunLoop driven by
  // hand. Edit a file or the flags and echoplay runs again 700 ms later.
  let { wasmUrl }: { wasmUrl: string } = $props();

  let files = $state<TreeFile[]>([
    { path: 'main.go', text: 'package main\n\nfunc main() {}\n' },
    { path: 'pkg/notes.txt', text: 'edit me' },
  ]);
  let flags = $state('');
  let progress = $state<Progress | null>(null);
  let result = $state<EchoEnvelope | null>(null);
  let cost = $state<Cost | null>(null);
  let error = $state('');
  let runs = $state(0);

  const loop = new RunLoop<EchoRequest, EchoEnvelope>({
    spawn: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
    request: () => ({
      wasm: untrack(() => wasmUrl),
      files: $state.snapshot(files),
      flags: flags.split(/\s+/).filter(Boolean),
    }),
    onProgress: (p) => { progress = p; },
    onReply: (reply: Reply<EchoEnvelope>) => {
      runs++;
      cost = reply.cost ?? null;
      if (reply.ok) {
        result = reply.value;
        error = '';
      } else {
        error = reply.error;
      }
    },
  });

  // untrack: run() calls request(), which reads files and flags. Read inside an effect, they
  // would become its dependencies, and the first edit would dispose the loop.
  $effect(() => {
    untrack(() => loop.run());

    return () => loop.dispose();
  });

  const edited = () => loop.schedule();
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

  {#if error}
    <p class="error">{error}</p>
  {/if}

  {#if result}
    <pre>{JSON.stringify(result, null, 2)}</pre>
  {/if}
</main>

<style>
  main { font-family: system-ui, sans-serif; max-width: 60rem; margin: 0 auto; }
  label { display: block; margin: 0.5rem 0; }
  input, textarea { display: block; width: 100%; font-family: ui-monospace, monospace; }
  .error { color: #b00020; }
  pre { background: #f4f4f4; padding: 0.5rem; overflow: auto; }
</style>
