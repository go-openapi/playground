// @vitest-environment happy-dom
import { createRawSnippet, flushSync, mount, unmount, type Component, type Snippet } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Booting from './Booting.svelte';
import Help from './Help.svelte';
import Notice from './Notice.svelte';
import SplitPane from './SplitPane.svelte';
import Tabs from './Tabs.svelte';
import ThemeToggle from './ThemeToggle.svelte';
import Toolbar from './Toolbar.svelte';
import type { PhaseLabels, Progress } from '../core/types.js';
import type { ThemeStore } from '../svelte/theme.svelte.js';

const text = (html: string) => createRawSnippet(() => ({ render: () => `<span>${html}</span>` }));
const mounted: ReturnType<typeof mount>[] = [];

function render<P extends Record<string, any>>(component: Component<P, any, any>, props: P) {
  const target = document.createElement('div');
  document.body.append(target);
  mounted.push(mount(component, { target, props }));
  flushSync();

  return target;
}

const key = (el: Element, k: string, shiftKey = false) => {
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true }));
  flushSync();
};

afterEach(() => {
  mounted.splice(0).forEach((m) => unmount(m));
  document.body.innerHTML = '';
});

describe('Tabs', () => {
  const tabs = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B', badge: '3' }, { id: 'c', label: 'C' }];

  it('moves and selects with the arrow keys, wrapping, and jumps with Home and End', () => {
    const props = $state({ tabs, active: 'a', label: 'Views', idPrefix: 'one' });
    const el = render(Tabs, props);
    const selected = () => el.querySelector('[aria-selected="true"]')!.id;

    key(el.querySelector('#one-tab-a')!, 'ArrowLeft');
    expect(selected()).toBe('one-tab-c');
    expect(props.active).toBe('c');

    key(el.querySelector('#one-tab-c')!, 'ArrowRight');
    expect(selected()).toBe('one-tab-a');

    key(el.querySelector('#one-tab-a')!, 'End');
    expect(props.active).toBe('c');
    key(el.querySelector('#one-tab-c')!, 'Home');
    expect(props.active).toBe('a');
  });

  it('keeps one tab in the tab order and prefixes ids', () => {
    const el = render(Tabs, { tabs, active: 'b', label: 'Views', idPrefix: 'two' });

    expect([...el.querySelectorAll('[role="tab"]')].map((t) => t.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
    expect(el.querySelector('#two-tab-b')!.getAttribute('aria-controls')).toBe('two-panel-b');
  });
});

describe('SplitPane', () => {
  const panes = { start: text('left'), end: text('right') };

  it('moves the separator with the keys, within min and max', () => {
    const el = render(SplitPane, { ...panes, initial: 50, min: 20, max: 80 });
    const sep = el.querySelector('[role="separator"]')!;
    const at = () => sep.getAttribute('aria-valuenow');

    key(sep, 'ArrowRight');
    expect(at()).toBe('52');
    key(sep, 'ArrowLeft', true);
    expect(at()).toBe('42');
    key(sep, 'Home');
    expect(at()).toBe('20');
    key(sep, 'ArrowLeft', true);
    expect(at()).toBe('20');
    key(sep, 'End');
    expect(at()).toBe('80');
    key(sep, 'Enter');
    expect(at()).toBe('50');
  });

  it('uses the up and down keys when stacked', () => {
    const el = render(SplitPane, { ...panes, stacked: true });
    const sep = el.querySelector('[role="separator"]')!;

    key(sep, 'ArrowRight');
    expect(sep.getAttribute('aria-valuenow')).toBe('50');
    key(sep, 'ArrowDown');
    expect(sep.getAttribute('aria-valuenow')).toBe('52');
    expect(sep.getAttribute('aria-orientation')).toBe('horizontal');
  });
});

describe('Booting', () => {
  const line = (el: Element) => el.querySelector('.line')!.textContent;

  it('names the program and shows the download size', () => {
    const props = $state<{ progress: Progress | null; program: string }>({
      progress: { phase: 'fetching', received: 2 * 1024 * 1024, total: 8 * 1024 * 1024 },
      program: 'the scanner',
    });
    const el = render(Booting, props);

    expect(line(el)).toBe('Fetching the scanner — 2.0 MB of 8.0 MB…');
    expect((el.querySelector('.fill') as HTMLElement).style.width).toBe('25%');

    props.progress = { phase: 'compiling' };
    flushSync();
    expect(line(el)).toBe('Compiling the scanner…');
    expect(el.querySelector('.track.indeterminate')).not.toBeNull();

    props.progress = { phase: 'running' };
    flushSync();
    expect(line(el)).toBe('Running…');
  });

  it('takes the app labels, and shows the explanation only while loading', () => {
    const props = $state<{ progress: Progress | null; program: string; labels: PhaseLabels; children: Snippet }>({
      progress: { phase: 'running' },
      program: 'the scanner',
      labels: { running: 'Scanning' },
      children: text('cached after the first visit'),
    });
    const el = render(Booting, props);

    expect(line(el)).toBe('Scanning…');
    expect(el.querySelector('.why')).toBeNull();

    props.progress = { phase: 'fetching' };
    flushSync();
    expect(el.querySelector('.why')!.textContent).toBe('cached after the first visit');
  });
});

describe('ThemeToggle', () => {
  const theme = (followsSite: boolean) =>
    ({ choice: 'auto', resolved: 'dark', followsSite, cycle: vi.fn() }) as unknown as ThemeStore;

  it('cycles the theme on click', () => {
    const t = theme(false);
    const el = render(ThemeToggle, { theme: t });
    el.querySelector('button')!.click();

    expect(t.cycle).toHaveBeenCalledOnce();
    expect(el.querySelector('button')!.title).toBe('Theme: follows your system (dark)');
  });

  it('draws nothing on a page with its own mode', () => {
    expect(render(ThemeToggle, { theme: theme(true) }).querySelector('button')).toBeNull();
  });
});

describe('Notice', () => {
  it('adds a dismiss button only with ondismiss', () => {
    const ondismiss = vi.fn();
    const plain = render(Notice, { children: text('hello') });
    const closable = render(Notice, { tone: 'advice', ondismiss, children: text('vendor it') });

    expect(plain.querySelector('button')).toBeNull();
    expect(closable.querySelector('.advice')).not.toBeNull();
    closable.querySelector('button')!.click();
    expect(ondismiss).toHaveBeenCalledOnce();
  });
});

describe('Toolbar', () => {
  it('draws the brand, the tag and both snippets in order', () => {
    const el = render(Toolbar, { brand: 'echoplay', tag: 'a demo', start: text('S'), end: text('E') });

    expect(el.querySelector('h1')!.textContent).toBe('echoplay');
    expect(el.querySelector('.tag')!.textContent).toBe('a demo');
    expect(el.querySelector('header')!.textContent!.replace(/\s+/g, '')).toBe('echoplayademoSE');
  });
});

describe('Help', () => {
  it('opens and closes the dialog through open', () => {
    const props = $state({ title: 'About', open: false, children: text('the keys') });
    const el = render(Help, props);
    const dialog = el.querySelector('dialog')!;

    expect(dialog.open).toBe(false);
    (el.querySelector('.mark') as HTMLButtonElement).click();
    flushSync();
    expect(props.open).toBe(true);
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('h2')!.textContent).toBe('About');

    props.open = false;
    flushSync();
    expect(dialog.open).toBe(false);
  });
});
