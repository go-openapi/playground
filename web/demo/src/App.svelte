<script lang="ts">
  import { onDestroy } from 'svelte';
  import { humanBytes, humanDuration, type TreeFile } from '@go-openapi/playground/core';
  import { WasiSession, createTheme, type MountProps } from '@go-openapi/playground/svelte';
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

  const theme = createTheme({ storageKey: 'echoplay-theme' });
  const edited = () => session.schedule();
  const progress = $derived(session.progress);
  const cost = $derived(session.cost);
</script>

<div class="pg-root" data-theme={theme.resolved}>
  <header class="bar">
    <span class="pg-label">echoplay</span>
    <span class="pg-muted pg-mono">{wasmUrl}</span>
    <span class="pg-pill">runs {runs}</span>
    {#if progress}
      <span class="pg-pill pg-pill-hint">{progress.phase}{progress.received !== undefined ? ` ${humanBytes(progress.received)}` : ''}</span>
    {:else if session.error}
      <span class="pg-pill pg-pill-error">failed</span>
    {:else if session.settled}
      <span class="pg-pill pg-pill-success">ok</span>
    {/if}
    <span class="spacer"></span>
    {#if !theme.followsSite}
      <button class="pg-btn-quiet" onclick={() => theme.cycle()}>theme: {theme.choice}</button>
    {/if}
    <button class="pg-btn-primary" onclick={() => session.run()} disabled={session.running}>Run</button>
  </header>

  <div class="panes">
    <section class="inputs pg-scroll">
      <label><span class="pg-label">Flags</span>
        <input type="text" bind:value={flags} oninput={edited} placeholder="-fail, -truncate, -sleep 2s, -alloc 64" />
      </label>
      {#each files as file (file.path)}
        <label><span class="pg-label">{file.path}</span><textarea bind:value={file.text} oninput={edited} rows="4"></textarea></label>
      {/each}
    </section>

    <section class="output">
      {#if cost}
        <p class="pg-faint cost">
          compile {humanDuration(cost.compileMs)} · instantiate {humanDuration(cost.instantiateMs)} ·
          run {humanDuration(cost.runMs)} · wall {humanDuration(cost.wallMs)} · memory {humanBytes(cost.memoryBytes)}
          {#each cost.steps as step}· {step.name} {humanDuration(step.ms)}{/each}
        </p>
      {/if}
      {#if session.error}
        <p class="pg-error message">{session.error}</p>
      {/if}
      <div class="pg-scroll">
        {#if session.result}
          <pre>{JSON.stringify(session.result, null, 2)}</pre>
        {/if}
      </div>
    </section>
  </div>
</div>

<style>
  .pg-root { display: flex; flex-direction: column; }
  .bar {
    display: flex; align-items: center; gap: var(--pg-s2);
    height: var(--pg-bar-h); padding: 0 var(--pg-s3);
    background: var(--pg-bg-sunken); border-bottom: 1px solid var(--pg-line);
  }
  .spacer { flex: 1; }
  .panes { display: grid; grid-template-columns: 1fr 1fr; flex: 1; min-height: 0; }
  .inputs { padding: var(--pg-s3); border-right: 1px solid var(--pg-line); }
  .output { display: flex; flex-direction: column; min-height: 0; }
  label { display: flex; flex-direction: column; gap: var(--pg-s1); margin-bottom: var(--pg-s3); }
  textarea {
    padding: var(--pg-s2); color: var(--pg-fg); background: var(--pg-bg-inset);
    border: 1px solid var(--pg-line); border-radius: var(--pg-r2); resize: vertical;
  }
  .cost, .message { padding: var(--pg-s2) var(--pg-s3); border-bottom: 1px solid var(--pg-line); }
</style>
