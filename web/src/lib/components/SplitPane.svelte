<script lang="ts">
  import { untrack, type Snippet } from 'svelte';

  // SplitPane shows two panes, side by side or stacked, with a separator between them. Drag the
  // separator to resize, or focus it with Tab and use the arrow keys (2%, or 10% with Shift), Home,
  // End, and Enter or a double-click to go back to initial. ratio is the first pane's share, in
  // percent, between min and max.
  //
  // stacked puts the panes one above the other. stackBelow does it by the split's own width, in
  // pixels: embedded in a doc page, the app may be half the window wide.

  let {
    start,
    end,
    initial = 50,
    min = 20,
    max = 80,
    startLabel = 'left pane',
    stacked = false,
    stackBelow,
  }: {
    start: Snippet;
    end: Snippet;
    initial?: number;
    min?: number;
    max?: number;
    startLabel?: string;
    stacked?: boolean;
    stackBelow?: number;
  } = $props();

  let width = $state(0);
  const vertical = $derived(stacked || (stackBelow !== undefined && width > 0 && width < stackBelow));

  // untrack reads initial once. A parent that re-renders with a new initial changes where Enter and
  // a double-click reset to, not the current ratio.
  let ratio = $state(untrack(() => initial));
  let container: HTMLDivElement;
  let dragging = $state(false);

  const clamp = (v: number) => Math.min(max, Math.max(min, v));

  function onPointerDown(event: PointerEvent) {
    // Pointer capture sends every move to the separator, even when a fast drag leaves it.
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    dragging = true;
  }

  function onPointerMove(event: PointerEvent) {
    if (!dragging) {
      return;
    }
    const box = container.getBoundingClientRect();
    const along = vertical
      ? ((event.clientY - box.top) / box.height) * 100
      : ((event.clientX - box.left) / box.width) * 100;

    ratio = clamp(along);
  }

  function onPointerUp(event: PointerEvent) {
    (event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId);
    dragging = false;
  }

  function onKeyDown(event: KeyboardEvent) {
    const step = event.shiftKey ? 10 : 2;
    const back = vertical ? 'ArrowUp' : 'ArrowLeft';
    const forward = vertical ? 'ArrowDown' : 'ArrowRight';

    switch (event.key) {
      case back:
        ratio = clamp(ratio - step);
        break;
      case forward:
        ratio = clamp(ratio + step);
        break;
      case 'Home':
        ratio = min;
        break;
      case 'End':
        ratio = max;
        break;
      case 'Enter':
      case ' ':
        ratio = initial;
        break;
      default:
        return;
    }
    event.preventDefault();
  }
</script>

<div
  class="split"
  class:stacked={vertical}
  class:dragging
  bind:this={container}
  bind:clientWidth={width}
  style="--ratio: {ratio}%"
>
  <div class="pane">{@render start()}</div>

  <!--
    The ARIA window-splitter pattern asks for a focusable role="separator". Svelte's a11y checks
    treat separator as non-interactive, so the two warnings are silenced here.
  -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div
    class="sep"
    role="separator"
    tabindex="0"
    aria-orientation={vertical ? 'horizontal' : 'vertical'}
    aria-label="Resize {startLabel}"
    aria-valuenow={Math.round(ratio)}
    aria-valuemin={min}
    aria-valuemax={max}
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
    ondblclick={() => (ratio = initial)}
    onkeydown={onKeyDown}
  ></div>

  <div class="pane">{@render end()}</div>
</div>

<style>
  .split {
    display: grid;
    grid-template-columns: var(--ratio) auto 1fr;
    flex: 1;
    min-height: 0;
    min-width: 0;
  }

  .split.stacked {
    grid-template-columns: 1fr;
    grid-template-rows: var(--ratio) auto 1fr;
  }

  .pane {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    background: var(--pg-bg);
  }

  /* The line is 1px wide; ::after widens the area that takes the pointer to 7px. */
  .sep {
    position: relative;
    width: 1px;
    background: var(--pg-line);
    cursor: col-resize;
    touch-action: none;
  }

  .split.stacked .sep {
    width: auto;
    height: 1px;
    cursor: row-resize;
  }

  .sep::after {
    content: '';
    position: absolute;
    inset: 0 -3px;
  }

  .split.stacked .sep::after {
    inset: -3px 0;
  }

  .sep:hover,
  .split.dragging .sep {
    background: var(--pg-accent);
  }

  /* During a drag the panes ignore the pointer, so a move over the editor does not select text. */
  .split.dragging .pane {
    pointer-events: none;
    user-select: none;
  }
</style>
