// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorView } from '@codemirror/view';
import type { Extension } from '@codemirror/state';
import Editor from './Editor.svelte';
import type { CursorRequest, GutterMark, Highlight } from './editor.js';

type Props = {
  text: string;
  language: Extension;
  label: string;
  readonly?: boolean;
  marks?: GutterMark[];
  highlight?: Highlight;
  cursorTo?: CursorRequest | null;
  onChange?: (text: string) => void;
  onCursorLine?: (line: number) => void;
};

const mounted: ReturnType<typeof mount>[] = [];

function setup(initial: Partial<Props> = {}) {
  const props = $state<Props>({ text: 'one\ntwo\nthree\n', language: [], label: 'source', ...initial });
  const target = document.createElement('div');
  document.body.append(target);
  mounted.push(mount(Editor, { target, props }));
  flushSync();
  const view = EditorView.findFromDOM(target.querySelector('.cm-editor') as HTMLElement)!;

  return { props, target, view };
}

afterEach(() => {
  mounted.splice(0).forEach((m) => unmount(m));
  document.body.innerHTML = '';
});

describe('Editor', () => {
  it('sends edits up and takes a new text from the parent', () => {
    const onChange = vi.fn();
    const t = setup({ onChange });

    t.view.dispatch({ changes: { from: 0, insert: 'zero\n' } });
    expect(onChange).toHaveBeenLastCalledWith('zero\none\ntwo\nthree\n');

    t.props.text = 'replaced';
    flushSync();
    expect(t.view.state.doc.toString()).toBe('replaced');
  });

  it('does not replace the document when the text comes back unchanged', () => {
    const t = setup();
    t.view.dispatch({ changes: { from: 3, insert: '!' }, selection: { anchor: 4 } });

    t.props.text = 'one!\ntwo\nthree\n';
    flushSync();
    expect(t.view.state.selection.main.head).toBe(4);
  });

  it('marks the state read-only and keeps the caret', () => {
    const onChange = vi.fn();
    const t = setup({ readonly: true, onChange });

    expect(t.view.state.readOnly).toBe(true);
    expect(t.target.querySelector('.cm-content')!.getAttribute('contenteditable')).toBe('true');
  });

  it('moves the cursor to a line, or selects a range', () => {
    const t = setup();

    t.props.cursorTo = { nonce: 1, line: 3 };
    flushSync();
    expect(t.view.state.selection.main.head).toBe(8);

    t.props.cursorTo = { nonce: 2, from: 4, to: 7 };
    flushSync();
    expect([t.view.state.selection.main.from, t.view.state.selection.main.to]).toEqual([4, 7]);

    t.props.cursorTo = { nonce: 3, line: 99 };
    flushSync();
    expect(t.view.state.doc.lineAt(t.view.state.selection.main.head).number).toBe(4);
  });

  it('reports the line when the reader moves the cursor, not when the text is replaced', () => {
    const onCursorLine = vi.fn();
    const t = setup({ onCursorLine });

    t.view.dispatch({ selection: { anchor: 5 } });
    expect(onCursorLine).toHaveBeenLastCalledWith(2);

    t.props.text = 'other\ntext\n';
    flushSync();
    expect(onCursorLine).toHaveBeenCalledTimes(1);
  });

  it('redraws the gutter when only the marks change', () => {
    const t = setup();
    const dots = () => [...t.target.querySelectorAll('.pg-cm-mark')].filter((d) => (d as HTMLElement).title);

    t.props.marks = [{ line: 2, severity: 'error', title: 'bad' }];
    flushSync();
    expect(dots().map((d) => d.className)).toEqual(['pg-cm-mark pg-cm-mark-error']);

    t.props.marks = [{ line: 2, severity: 'hint', title: 'fine' }, { line: 2, severity: 'warning', title: 'meh' }];
    flushSync();
    expect(dots().map((d) => [d.className, (d as HTMLElement).title])).toEqual([['pg-cm-mark pg-cm-mark-warning', 'meh\nfine']]);

    t.props.marks = [];
    flushSync();
    expect(dots()).toEqual([]);
  });

  it('highlights a line range', () => {
    const t = setup();

    t.props.highlight = { from: 2, to: 3 };
    flushSync();
    expect(t.target.querySelectorAll('.pg-cm-tracked')).toHaveLength(2);

    t.props.highlight = null;
    flushSync();
    expect(t.target.querySelectorAll('.pg-cm-tracked')).toHaveLength(0);
  });
});
