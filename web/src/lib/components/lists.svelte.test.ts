// @vitest-environment happy-dom
import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorView } from '@codemirror/view';
import Examples from './Examples.svelte';
import FileTree from './FileTree.svelte';
import DiffEditor from './diff/DiffEditor.svelte';

const mounted: ReturnType<typeof mount>[] = [];

function render<P extends Record<string, any>>(component: Component<P, any, any>, props: P) {
  const target = document.createElement('div');
  document.body.append(target);
  mounted.push(mount(component, { target, props }));
  flushSync();

  return target;
}

const key = (el: Element, k: string) => {
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  flushSync();
};

afterEach(() => {
  mounted.splice(0).forEach((m) => unmount(m));
  document.body.innerHTML = '';
});

describe('FileTree', () => {
  const paths = ['main.go', 'pkg/a/one.go', 'pkg/a/two.go', 'vendor/x/y/z.go'];
  const names = (el: Element) => [...el.querySelectorAll('[role="treeitem"]')].map((r) => r.textContent!.replace(/\s+/g, ''));

  it('opens top-level directories except folded ones, collapsing single-child chains', () => {
    const el = render(FileTree, { paths, selected: 'main.go', folded: (d: string) => d.startsWith('vendor'), onPick: () => {} });

    expect(names(el)).toEqual(['▾pkg/a', 'one.go', 'two.go', '▸vendor/x/y', 'main.go']);
  });

  it('opens the path to the selected file, even inside a folded directory', () => {
    const el = render(FileTree, { paths, selected: 'vendor/x/y/z.go', folded: (d: string) => d.startsWith('vendor'), onPick: () => {} });

    expect(names(el)).toContain('z.go');
  });

  it('moves with the keys, opens and closes directories, and picks a file; the first toggle keeps the rest open', () => {
    const onPick = vi.fn();
    const el = render(FileTree, { paths, selected: 'main.go', onPick });
    const tree = el.querySelector('[role="tree"]')!;
    const at = () => el.querySelector(`#${CSS.escape(tree.getAttribute('aria-activedescendant')!)}`)!.textContent!.replace(/\s+/g, '');

    expect(at()).toBe('▾pkg/a');
    key(tree, 'ArrowLeft');
    expect(names(el)).toEqual(['▸pkg/a', '▾vendor/x/y', 'z.go', 'main.go']);
    key(tree, 'ArrowRight');
    key(tree, 'ArrowDown');
    expect(at()).toBe('one.go');
    key(tree, 'Enter');
    expect(onPick).toHaveBeenCalledWith('pkg/a/one.go');
    key(tree, 'End');
    expect(at()).toBe('main.go');
  });

  it('draws marks and the current file', () => {
    const el = render(FileTree, { paths, selected: 'pkg/a/two.go', marks: new Map([['main.go', 'error' as const]]), onPick: () => {} });

    expect(el.querySelector('.current')!.textContent).toContain('two.go');
    expect(el.querySelectorAll('.dot')).toHaveLength(1);
    expect(el.querySelector('.dot-error')!.closest('li')!.textContent).toContain('main.go');
  });

  it('keeps row ids apart between two trees', () => {
    const a = render(FileTree, { paths, selected: 'main.go', onPick: () => {} });
    const b = render(FileTree, { paths, selected: 'main.go', onPick: () => {} });

    expect(a.querySelector('li')!.id).not.toBe(b.querySelector('li')!.id);
  });
});

describe('Examples', () => {
  const entries = [
    { id: 'a', label: 'Anchors', group: 'Basics' },
    { id: 'b', label: 'Blocks', group: 'Basics', description: 'literal and folded' },
    { id: 'c', label: 'Comments', group: 'Advanced' },
  ];

  it('lists entries under group headings, ticks the current one, and closes on a pick', () => {
    const onOpen = vi.fn();
    const el = render(Examples, { entries, current: 'b', onOpen });
    const trigger = el.querySelector('.trigger') as HTMLButtonElement;

    trigger.click();
    flushSync();
    expect([...el.querySelectorAll('.group')].map((g) => g.textContent)).toEqual(['Basics', 'Advanced']);
    expect(el.querySelector('[aria-current="true"]')!.textContent).toContain('Blocks');
    expect(el.querySelector('.blurb')!.textContent).toBe('literal and folded');

    (el.querySelectorAll('.item')[2] as HTMLButtonElement).click();
    flushSync();
    expect(onOpen).toHaveBeenCalledWith('c');
    expect(el.querySelector('.list')).toBeNull();
  });

  it('closes on a click outside, including inside another playground', () => {
    const one = render(Examples, { entries, current: null, onOpen: () => {} });
    const two = render(Examples, { entries, current: null, onOpen: () => {}, button: 'Presets' });

    (one.querySelector('.trigger') as HTMLButtonElement).click();
    flushSync();
    expect(one.querySelector('.list')).not.toBeNull();

    (two.querySelector('.trigger') as HTMLButtonElement).click();
    flushSync();
    expect(one.querySelector('.list')).toBeNull();
    expect(two.querySelector('.list')).not.toBeNull();
    expect(two.querySelector('.trigger')!.textContent).toContain('Presets');
    expect(one.querySelector('.trigger')!.getAttribute('aria-controls')).not.toBe(two.querySelector('.trigger')!.getAttribute('aria-controls'));
  });
});

describe('DiffEditor', () => {
  it('shows the deleted lines of original above the new text', () => {
    const el = render(DiffEditor, { text: 'one\nTWO\nthree\n', original: 'one\ntwo\nthree\n', language: [], label: 'diff', readonly: true });
    const view = EditorView.findFromDOM(el.querySelector('.cm-editor') as HTMLElement)!;

    expect(view.state.doc.toString()).toBe('one\nTWO\nthree\n');
    expect(el.querySelector('.cm-deletedChunk')?.textContent).toContain('two');
    expect(el.querySelector('.cm-changedLine')?.textContent).toContain('TWO');
  });
});
