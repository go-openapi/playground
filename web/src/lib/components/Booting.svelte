<script lang="ts">
  import type { Snippet } from 'svelte';
  import { humanBytes } from '../core/format.js';
  import type { PhaseLabels, Progress } from '../core/types.js';

  // Booting shows the first visit's download and compile, with a progress bar, so a slow network
  // does not look like a broken page. The bar fills when the response gave a length, and sweeps
  // when it did not.

  let {
    progress,
    program,
    labels = {},
    children,
  }: {
    /** The session's progress; null draws the running line. */
    progress: Progress | null;
    /** What is being fetched and compiled, as in "Fetching the scanner": "the scanner", "go-swagger". */
    program: string;
    /** Replaces the default line of a phase: { running: 'Scanning' }. */
    labels?: PhaseLabels;
    /** Shown under the bar while fetching or compiling: what the download is and that it is cached. */
    children?: Snippet;
  } = $props();

  const fraction = $derived.by(() => {
    if (progress?.phase !== 'fetching' || !progress.total || !progress.received) {
      return null;
    }

    return Math.min(1, progress.received / progress.total);
  });

  const line = $derived.by(() => {
    const p = progress;
    switch (p?.phase) {
      case 'fetching':
        return labels.fetching ?? (p.received
          ? `Fetching ${program} — ${humanBytes(p.received)}${p.total ? ` of ${humanBytes(p.total)}` : ''}`
          : `Fetching ${program}`);
      case 'compiling':
        return labels.compiling ?? `Compiling ${program}`;
      default:
        return labels.running ?? 'Running';
    }
  });
</script>

<div class="boot" role="status" aria-live="polite">
  <p class="line">{line}…</p>

  <div class="track" class:indeterminate={fraction === null}>
    <div class="fill" style={fraction === null ? undefined : `width: ${fraction * 100}%`}></div>
  </div>

  {#if children && (progress?.phase === 'fetching' || progress?.phase === 'compiling')}
    <p class="why pg-faint">{@render children()}</p>
  {/if}
</div>

<style>
  .boot {
    display: flex;
    flex-direction: column;
    gap: var(--pg-s2);
    padding: var(--pg-s5) var(--pg-s4);
    max-width: 32rem;
  }

  .line {
    font-size: var(--pg-fs-sm);
    color: var(--pg-fg-muted);
    font-variant-numeric: tabular-nums;
  }

  .track {
    height: 3px;
    background: var(--pg-bg-inset);
    border-radius: 999px;
    overflow: hidden;
  }

  .fill {
    height: 100%;
    background: var(--pg-accent);
    transition: width 120ms linear;
  }

  .track.indeterminate .fill {
    width: 35%;
    animation: sweep 1.1s ease-in-out infinite;
  }

  @keyframes sweep {
    from { margin-left: -35%; }
    to { margin-left: 100%; }
  }

  .why {
    font-size: var(--pg-fs-xs);
    line-height: 1.5;
  }

  @media (prefers-reduced-motion: reduce) {
    .track.indeterminate .fill {
      width: 100%;
      animation: none;
      opacity: 0.4;
    }
  }
</style>
