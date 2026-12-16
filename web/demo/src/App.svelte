<script lang="ts">
  import { onDestroy } from 'svelte';
  import { go } from '@codemirror/lang-go';
  import type { TreeFile } from '@go-openapi/playground/core';
  import { WasiSession, createTheme, type MountProps } from '@go-openapi/playground/svelte';
  import {
    Booting, ChoiceOption, DiagnosticsDrawer, Editor, Examples, FileTree, Help, Notice, OptionGroup, OptionsPanel,
    SplitPane, StatusBar, Tabs, TextOption, ThemeToggle, Toggle, Toolbar,
    type CursorRequest, type DiagnosticRow, type GutterMark,
  } from '@go-openapi/playground/components';
  import { DiffEditor } from '@go-openapi/playground/components/diff';
  import type { EchoEnvelope, EchoRequest } from './echo.js';

  // The bench for the library: echoplay behind the shared components. Edit a file or an option and
  // echoplay runs again 700 ms later.
  let { wasmUrl }: MountProps = $props();

  const examples: Record<string, { label: string; group: string; description: string; files: TreeFile[] }> = {
    hello: {
      label: 'Hello', group: 'Small', description: 'one Go file and a note',
      files: [
        { path: 'main.go', text: 'package main\n\nfunc main() {}\n' },
        { path: 'pkg/notes.txt', text: 'edit me' },
      ],
    },
    module: {
      label: 'Module', group: 'Larger', description: 'a module with a vendored dependency',
      files: [
        { path: 'go.mod', text: 'module example.com/m\n\ngo 1.26\n' },
        { path: 'cmd/m/main.go', text: 'package main\n\nimport "example.com/m/pkg/a"\n\nfunc main() { a.Run() }\n' },
        { path: 'pkg/a/a.go', text: 'package a\n\nfunc Run() {}\n' },
        { path: 'vendor/github.com/x/y/y.go', text: 'package y\n' },
      ],
    },
  };
  const entries = Object.entries(examples).map(([id, e]) => ({ id, label: e.label, group: e.group, description: e.description }));

  let example = $state<string | null>('hello');
  let files = $state<TreeFile[]>(structuredClone(examples.hello.files));
  let view = $state('result');
  let options = $state({ fail: false, truncate: false, sleep: '', alloc: '0' });
  let showOptions = $state(false);
  const flags = $derived([
    ...(options.fail ? ['-fail'] : []),
    ...(options.truncate ? ['-truncate'] : []),
    ...(options.sleep ? ['-sleep', options.sleep] : []),
    ...(options.alloc !== '0' ? ['-alloc', options.alloc] : []),
  ]);
  let active = $state('main.go');
  let showNotice = $state(true);

  const session = new WasiSession<EchoRequest, EchoEnvelope>({
    spawn: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
    request: () => ({
      wasm: wasmUrl ?? new URL('echoplay.wasm', location.href).href,
      files,
      flags,
    }),
    keepResultOnError: true,
  });

  $effect(() => session.run());
  onDestroy(() => session.dispose());

  const theme = createTheme({ storageKey: 'echoplay-theme' });
  const file = $derived(files.find((f) => f.path === active) ?? files[0]);
  const original = $derived(example ? examples[example].files.find((f) => f.path === file.path)?.text ?? '' : '');
  // A hint on each file whose line count echoplay reported as odd, to show FileTree's marks.
  const fileMarks = $derived(new Map((session.result?.files ?? [])
    .filter((f) => f.lines % 2 === 1)
    .map((f) => [f.path, 'hint' as const])));

  function open(id: string) {
    example = id;
    files = structuredClone(examples[id].files);
    active = files[0].path;
    session.clear();
    session.run();
  }
  const tabs = $derived(files.map((f) => {
    const lines = session.result?.files.find((r) => r.path === f.path)?.lines;

    return { id: f.path, label: f.path, badge: lines === undefined ? undefined : `${lines}` };
  }));
  // A mark on the last line of each file, to show the gutter following the result.
  const marks = $derived.by((): GutterMark[] => {
    const lines = session.result?.files.find((r) => r.path === active)?.lines;

    return lines ? [{ line: lines, severity: 'hint', title: `echoplay counted ${lines} lines` }] : [];
  });

  // Diagnostics to show the drawer: an info summary of the run, a hint per file with an odd line
  // count, and an error when the run failed.
  const rows = $derived.by((): DiagnosticRow[] => {
    const odd = (session.result?.files ?? []).filter((f) => f.lines % 2 === 1).map((f) => ({
      severity: 'hint' as const,
      message: `${f.lines} lines, an odd count`,
      location: `${f.path}:${f.lines}`,
      code: 'odd',
      key: f.path,
      data: f,
    }));

    const summary: DiagnosticRow[] = session.result
      ? [{ severity: 'info', message: `echoplay listed ${session.result.files.length} files`, code: 'summary', key: 'summary' }]
      : [];
    const all = [...summary, ...odd];

    return session.error ? [{ severity: 'error', message: session.error, code: 'run', key: 'run' }, ...all] : all;
  });

  let cursorTo = $state<CursorRequest | undefined>();
  let nonce = 0;
  function reveal(row: DiagnosticRow) {
    const f = row.data as { path: string; lines: number } | undefined;
    if (f) {
      active = f.path;
      cursorTo = { line: f.lines, nonce: ++nonce };
    }
  }

  function edit(text: string) {
    file.text = text;
    session.schedule();
  }
</script>

<div class="pg-root shell" data-theme={theme.resolved}>
  <Toolbar brand="echoplay" tag="a demo of @go-openapi/playground">
    {#snippet start()}
      <button class="pg-btn" class:pg-on={showOptions} aria-pressed={showOptions} onclick={() => (showOptions = !showOptions)}>
        Options
      </button>
    {/snippet}
    {#snippet end()}
      <Examples {entries} current={example} onOpen={open} />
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

  {#if showOptions}
    <OptionsPanel label="echoplay options">
      <OptionGroup title="Misbehave">
        <Toggle label="Fail" help="exit 1 before writing anything" bind:checked={options.fail} onchange={() => session.run()} />
        <Toggle label="Truncate" help="write half the envelope and exit 0" bind:checked={options.truncate} onchange={() => session.run()} />
      </OptionGroup>
      <OptionGroup title="Load">
        <TextOption label="Sleep" placeholder="2s" mono bind:value={options.sleep} onchange={() => session.run()} />
        <ChoiceOption label="Allocate" choices={[{ value: '0', label: 'nothing' }, { value: '16', label: '16 MB' }, { value: '64', label: '64 MB' }]}
          bind:value={options.alloc} onchange={() => session.run()} />
      </OptionGroup>
      {#snippet after()}
        <span class="pg-mono command">$ echoplay {flags.join(' ')}</span>
      {/snippet}
    </OptionsPanel>
  {/if}

  <SplitPane startLabel="the files" stackBelow={720}>
    {#snippet start()}
      <div class="files">
        <div class="tree">
          <div class="pg-pane-head"><span class="pg-label">Tree</span></div>
          <FileTree paths={files.map((f) => f.path)} selected={file.path} marks={fileMarks}
            folded={(d) => d.startsWith('vendor')} onPick={(p) => (active = p)} />
        </div>
        <div class="pg-pane">
          <Tabs {tabs} bind:active label="Files" idPrefix="echoplay" />
          <div class="body" role="tabpanel" id="echoplay-panel-{file.path}" aria-labelledby="echoplay-tab-{file.path}">
            {#key file.path}
              <Editor text={file.text} language={go()} label={file.path} {marks} {cursorTo} onChange={edit} />
            {/key}
          </div>
          <p class="pg-pane-foot pg-mono">{file.path} · {file.text.length} bytes</p>
        </div>
      </div>
    {/snippet}
    {#snippet end()}
      <div class="pg-pane">
        {#if !session.settled}
          <Booting progress={session.progress} program="echoplay">
            echoplay, compiled to WebAssembly. Your browser caches it after the first visit.
          </Booting>
        {:else}
          <Tabs tabs={[{ id: 'result', label: 'Result' }, { id: 'diff', label: `Diff of ${file.path}` }]}
            bind:active={view} label="Output" idPrefix="echoplay-out">
            {#snippet end()}
              <span class="pg-pill">{session.result?.files.length ?? 0} files</span>
            {/snippet}
          </Tabs>
          {#if view === 'diff'}
            <div class="body">
              {#key `${file.path} ${original}`}
                <DiffEditor text={file.text} {original} language={go()} readonly label="Diff of {file.path}" />
              {/key}
            </div>
          {:else}
            {#if session.error}<p class="pg-error message">{session.error}</p>{/if}
            <div class="pg-scroll">
              {#if session.result}<pre>{JSON.stringify(session.result, null, 2)}</pre>{/if}
            </div>
          {/if}
        {/if}
      </div>
    {/snippet}
  </SplitPane>

  <DiagnosticsDrawer {rows} settled={session.settled} onPick={reveal} onBrowse={reveal} />

  <StatusBar {session} guest={session.result} program="echoplay">
    {#snippet start()}<span>{files.length} files</span>{/snippet}
  </StatusBar>
</div>

<style>
  .shell { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; }
  .files { display: flex; height: 100%; min-height: 0; }
  .tree { display: flex; flex-direction: column; width: 12rem; flex: none; border-right: 1px solid var(--pg-line); }
  .body { display: flex; flex: 1; min-height: 0; }
  .message { padding: var(--pg-s2) var(--pg-s3); border-bottom: 1px solid var(--pg-line); }
  .command { padding: var(--pg-s1) var(--pg-s2); background: var(--pg-bg-inset); border-radius: var(--pg-r1); }
</style>
