<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { BaseEnvelope } from '../core/envelope.js';
  import { humanBytes, humanDuration } from '../core/format.js';
  import type { PhaseLabels } from '../core/types.js';
  import type { WasiSession } from '../svelte/session.svelte.js';
  import { breakdown, memoryDetail } from './status.js';

  // StatusBar draws the session's state on one line: what the worker is doing, or how long the last
  // run took and how much memory it used. The tooltips split both numbers. The app's own counts go
  // in the start and end snippets.

  let {
    session,
    guest,
    program,
    labels = {},
    idle = 'not run yet',
    failed = 'failed',
    done = 'ran in',
    privacy = 'Runs in your browser · nothing is uploaded',
    start,
    end,
  }: {
    session: WasiSession<any, any>;
    /** The last result's shared envelope fields, for the guest's timings and runtime stats. */
    guest?: BaseEnvelope | null;
    /** What is fetched, as in "fetching the scanner…": "the scanner", "go-swagger". */
    program: string;
    /** Replaces the line of a phase. StatusBar lowercases its first letter: { running: 'Scanning' } shows "scanning…". */
    labels?: PhaseLabels;
    /** Shown before the first run. */
    idle?: string;
    /** Shown when the last run failed. */
    failed?: string;
    /** Put before the duration of the last run: "ran in 1.2 s". */
    done?: string;
    /** The line at the right end. Empty hides it. */
    privacy?: string;
    /** Drawn first, followed by a separator: file and line counts. */
    start?: Snippet;
    /** Drawn after the run state: the app's verdict or result counts. */
    end?: Snippet;
  } = $props();

  const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

  const live = $derived.by(() => {
    switch (session.progress?.phase) {
      case 'fetching':
        return labels.fetching ? lower(labels.fetching) : `fetching ${program}`;
      case 'compiling':
        return labels.compiling ? lower(labels.compiling) : 'compiling';
      default:
        return labels.running ? lower(labels.running) : 'running';
    }
  });

  const cost = $derived(session.cost);
</script>

<footer class="status">
  {#if start}
    {@render start()}
    <span class="sep" aria-hidden="true"></span>
  {/if}

  {#if session.running}
    <span class="live" aria-live="polite">{live}…</span>
  {:else if session.error}
    <span class="pg-error" title={session.error}>{failed}</span>
  {:else if session.settled && cost}
    <span aria-live="polite" title={breakdown(cost, guest)}>{done} {humanDuration(cost.wallMs)}</span>
    {#if cost.memoryBytes > 0}
      <span class="pg-faint" title={memoryDetail(cost, guest)}>· {humanBytes(cost.memoryBytes)}</span>
    {/if}
  {:else}
    <span class="pg-faint">{idle}</span>
  {/if}

  {#if end}
    <span class="sep" aria-hidden="true"></span>
    {@render end()}
  {/if}

  <span class="grow"></span>

  {#if privacy}
    <span class="pg-faint privacy">{privacy}</span>
  {/if}
</footer>

<style>
  .status {
    display: flex;
    align-items: center;
    gap: var(--pg-s2);
    flex: none;
    height: 1.75rem;
    padding: 0 var(--pg-s3);
    overflow: hidden;
    white-space: nowrap;
    font-size: var(--pg-fs-xs);
    color: var(--pg-fg-muted);
    background: var(--pg-bg-sunken);
    border-top: 1px solid var(--pg-line);
    font-variant-numeric: tabular-nums;
  }

  .sep {
    flex: none;
    width: 1px;
    height: 0.9rem;
    background: var(--pg-line);
  }

  .grow {
    flex: 1;
  }

  @media (width < 52rem) {
    .privacy {
      display: none;
    }
  }
</style>
