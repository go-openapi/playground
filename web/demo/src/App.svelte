<script lang="ts">
  import { onDestroy } from 'svelte';
  import { go } from '@codemirror/lang-go';
  import { humanBytes, humanDuration, type TreeFile } from '@go-openapi/playground/core';
  import { WasiSession, createTheme, type MountProps } from '@go-openapi/playground/svelte';
  import {
    Booting, Editor, Help, Notice, SplitPane, Tabs, ThemeToggle, Toolbar,
    type GutterMark,
  } from '@go-openapi/playground/components';
  import type { EchoEnvelope, EchoRequest } from './echo';

  // The bench for the library: echoplay behind the shared components. Edit a file or the flags and
  // echoplay runs again 700 ms later.
  let { wasmUrl }: MountProps = $props();

  let files = $state<TreeFile[]>([
    { path: 'main.go', text: 'package main\n\nfunc main() {}\n' },
    { path: 'pkg/notes.txt', text: 'edit me' },
  ]);
  let flags = $state('');
  let active = $state('main.go');
  let showNotice = $state(true);

  const session = new WasiSession<EchoRequest, EchoEnvelope>({
    spawn: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
    request: () => ({
      wasm: wasmUrl ?? new URL('echoplay.wasm', location.href).href,
      files,
      flags: flags.split(/\s+/).filter(Boolean),
    }),
    keepResultOnError: true,
  });

  $effect(() => session.run());
  onDestroy(() => session.dispose());

  const theme = createTheme({ storageKey: 'echoplay-theme' });
  const file = $derived(files.find((f) => f.path === active)!);
  const tabs = $derived(files.map((f) => {
    const lines = session.result?.files.find((r) => r.path === f.path)?.lines;

    return { id: f.path, label: f.path, badge: lines === undefined ? undefined : `${lines}` };
  }));
  // A mark on the last line of each file, to show the gutter following the result.
  const marks = $derived.by((): GutterMark[] => {
    const lines = session.result?.files.find((r) => r.path === active)?.lines;

    return lines ? [{ line: lines, severity: 'hint', title: `echoplay counted ${lines} lines` }] : [];
  });

  function edit(text: string) {
    file.text = text;
    session.schedule();
  }
</script>

<div class="pg-root shell" data-theme={theme.resolved}>
  <Toolbar brand="echoplay" tag="a demo of @go-openapi/playground">
    {#snippet start()}
      <input type="text" bind:value={flags} oninput={() => session.schedule()} placeholder="flags: -fail, -sleep 2s" aria-label="Flags" />
    {/snippet}
    {#snippet end()}
      <Help title="The echoplay demo">
        <p class="prose">echoplay lists the files it is given, with their sizes. Press <kbd>Run</kbd> or edit a file.</p>
      </Help>
      <ThemeToggle {theme} />
      <button class="pg-btn-primary" onclick={() => session.run()} disabled={session.running}>Run</button>
    {/snippet}
  </Toolbar>

  {#if showNotice}
    <Notice ondismiss={() => (showNotice = false)}>The demo runs echoplay.wasm in a worker.</Notice>
  {/if}

  <SplitPane startLabel="the files">
    {#snippet start()}
      <div class="pane">
        <Tabs {tabs} bind:active label="Files" idPrefix="echoplay" />
        <div class="body" role="tabpanel" id="echoplay-panel-{active}" aria-labelledby="echoplay-tab-{active}">
          {#key active}
            <Editor text={file.text} language={go()} label={file.path} {marks} onChange={edit} />
          {/key}
        </div>
      </div>
    {/snippet}
    {#snippet end()}
      <div class="pane">
        {#if !session.settled}
          <Booting progress={session.progress} program="echoplay">
            echoplay, compiled to WebAssembly. Your browser caches it after the first visit.
          </Booting>
        {:else}
          {#if session.error}<p class="pg-error message">{session.error}</p>{/if}
          <div class="pg-scroll">
            {#if session.result}<pre>{JSON.stringify(session.result, null, 2)}</pre>{/if}
          </div>
        {/if}
      </div>
    {/snippet}
  </SplitPane>

  <footer class="status pg-faint">
    {#if session.running}
      {session.progress?.phase}{session.progress?.received !== undefined ? ` ${humanBytes(session.progress.received)}` : ''}
    {:else if session.cost}
      compile {humanDuration(session.cost.compileMs)} · run {humanDuration(session.cost.runMs)} ·
      wall {humanDuration(session.cost.wallMs)} · memory {humanBytes(session.cost.memoryBytes)}
    {/if}
  </footer>
</div>

<style>
  .shell { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; }
  .pane { display: flex; flex-direction: column; height: 100%; min-height: 0; }
  .body { display: flex; flex: 1; min-height: 0; }
  .message { padding: var(--pg-s2) var(--pg-s3); border-bottom: 1px solid var(--pg-line); }
  .status {
    flex: none; padding: var(--pg-s1) var(--pg-s3); font-size: var(--pg-fs-xs);
    background: var(--pg-bg-sunken); border-top: 1px solid var(--pg-line);
  }
</style>
