<script lang="ts">
  import { onMount, onDestroy, untrack } from 'svelte';
  import { EditorView, keymap } from '@codemirror/view';
  import { EditorState, Compartment, type Extension } from '@codemirror/state';
  import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
  import {
    baseExtensions, lineOfSelection, scrollTo, setHighlight, setMarks, setSearch,
    type CursorRequest, type GutterMark, type Highlight, type Matches,
  } from './editor.js';

  // Editor is a CodeMirror view for an editable source or a read-only result. The parent owns the
  // text: onChange sends each edit up, and a new text prop replaces the document only when it
  // differs, so an edit coming back from the store does not move the cursor.

  let {
    text,
    language,
    readonly = false,
    marks = [],
    matches = { lines: [], current: null },
    highlight = null,
    revealLine = null,
    cursorTo = null,
    onChange,
    onCursorLine,
    label,
    extensions = [],
  }: {
    text: string;
    language: Extension;
    readonly?: boolean;
    marks?: GutterMark[];
    matches?: Matches;
    highlight?: Highlight;
    /** Bumped by the caller to ask for a line to be brought into view. */
    revealLine?: { line: number; nonce: number } | null;
    /**
     * Bumped to move the cursor to a line, or to select a range, and scroll to it. A search that
     * moves the cursor keeps everything that follows the cursor working.
     */
    cursorTo?: CursorRequest | null;
    onChange?: (text: string) => void;
    onCursorLine?: (line: number) => void;
    label: string;
    /** More CodeMirror extensions, read once when the view is built. DiffEditor passes its merge view here. */
    extensions?: Extension[];
  } = $props();

  let host: HTMLDivElement;
  let view: EditorView | null = null;
  let lastLine = 0;
  const languageOf = new Compartment();

  onMount(() => {
    view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: text,
        extensions: [
          keymap.of([...defaultKeymap, ...historyKeymap]),
          history(),
          languageOf.of(language),
          // readOnly blocks edits but keeps the view editable, so a read-only pane keeps its caret,
          // arrow keys, Home/End and PgUp/PgDn. Turning editable off drops contenteditable and all
          // of these with it.
          EditorState.readOnly.of(readonly),
          EditorView.contentAttributes.of({ 'aria-label': label }),
          ...baseExtensions,
          ...untrack(() => extensions),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !readonly) {
              onChange?.(update.state.doc.toString());
            }
            // Only a cursor the reader moved, and only when it changes line. A new document also
            // sets a selection; reporting it would send line 1 after every run.
            if (update.selectionSet && !update.docChanged) {
              const line = lineOfSelection(update.state);
              if (line !== lastLine) {
                lastLine = line;
                onCursorLine?.(line);
              }
            }
          }),
        ],
      }),
    });
  });

  onDestroy(() => view?.destroy());

  // Replace the document only when it differs: an edit comes back through the store as a new text,
  // and replacing it would move the cursor to the end.
  $effect(() => {
    const next = text;
    if (view && next !== view.state.doc.toString()) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next } });
    }
  });

  $effect(() => {
    view?.dispatch({ effects: languageOf.reconfigure(language) });
  });

  $effect(() => {
    view?.dispatch({ effects: setMarks.of(marks) });
  });

  $effect(() => {
    view?.dispatch({ effects: setSearch.of(matches) });
  });

  $effect(() => {
    const ask = cursorTo;
    if (!view || !ask) {
      return;
    }
    const length = view.state.doc.length;
    let selection: { anchor: number; head?: number };
    if ('line' in ask) {
      const clamped = Math.max(1, Math.min(ask.line, view.state.doc.lines));
      selection = { anchor: view.state.doc.line(clamped).from };
    } else {
      selection = { anchor: Math.min(ask.from, length), head: Math.min(ask.to, length) };
    }
    view.dispatch({ selection, scrollIntoView: true });
  });

  $effect(() => {
    view?.dispatch({ effects: setHighlight.of(highlight) });
  });

  $effect(() => {
    const ask = revealLine;
    if (view && ask) {
      scrollTo(view, ask.line);
    }
  });

  export function focusLine(line: number) {
    if (!view) {
      return;
    }
    const clamped = Math.max(1, Math.min(line, view.state.doc.lines));
    const pos = view.state.doc.line(clamped).from;
    view.dispatch({ selection: { anchor: pos }, scrollIntoView: true });
    view.focus();
  }
</script>

<div class="editor" bind:this={host}></div>

<style>
  .editor {
    flex: 1;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
  }

  .editor :global(.cm-editor) {
    height: 100%;
  }
</style>
