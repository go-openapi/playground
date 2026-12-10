// @vitest-environment happy-dom
import { createRawSnippet, flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChoiceOption from './ChoiceOption.svelte';
import DiagnosticsDrawer from './DiagnosticsDrawer.svelte';
import OptionGroup from './OptionGroup.svelte';
import OptionsPanel from './OptionsPanel.svelte';
import StatusBar from './StatusBar.svelte';
import TextOption from './TextOption.svelte';
import Toggle from './Toggle.svelte';
import type { DiagnosticRow } from './diagnostics.js';
import type { Cost, Progress } from '../core/types.js';
import type { WasiSession } from '../svelte/session.svelte.js';

const text = (html: string) => createRawSnippet(() => ({ render: () => `<span>${html}</span>` }));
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

const click = (el: Element) => {
  (el as HTMLElement).click();
  flushSync();
};

const words = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

afterEach(() => {
  mounted.splice(0).forEach((m) => unmount(m));
  document.body.innerHTML = '';
});

describe('StatusBar', () => {
  const cost: Cost = { compileMs: 0, instantiateMs: 5, runMs: 40, wallMs: 52, memoryBytes: 3 * 1024 * 1024, steps: [] };

  // The fields StatusBar reads, as runes, standing in for a WasiSession.
  function fakeSession() {
    const session = $state({
      running: false,
      progress: null as Progress | null,
      error: '',
      settled: false,
      cost: null as Cost | null,
    });

    return session;
  }

  it('shows idle, each phase, a failure, then the run time and memory', () => {
    const session = fakeSession();
    const props = $state({
      session: session as unknown as WasiSession<any, any>,
      program: 'the scanner',
      labels: { running: 'Scanning' },
      start: text('3 files'),
      end: text('2 paths'),
    });
    const el = render(StatusBar, props);
    const status = el.querySelector('footer')!;

    expect(words(status)).toBe('3 files not run yet 2 paths Runs in your browser · nothing is uploaded');

    session.running = true;
    session.progress = { phase: 'fetching', received: 10 };
    flushSync();
    expect(words(status)).toContain('fetching the scanner…');

    session.progress = { phase: 'compiling' };
    flushSync();
    expect(words(status)).toContain('compiling…');

    session.progress = { phase: 'running' };
    flushSync();
    expect(words(status)).toContain('scanning…');

    session.running = false;
    session.error = 'worker crashed';
    flushSync();
    expect(el.querySelector('.pg-error')!.getAttribute('title')).toBe('worker crashed');

    session.error = '';
    session.settled = true;
    session.cost = cost;
    flushSync();
    expect(words(status)).toContain('ran in 52ms · 3.0 MB');
    expect(status.querySelector('[title^="fetch and compile"]')!.getAttribute('title')).toContain('run 40ms');
  });

  it('hides the privacy line when it is empty, and uses the app words', () => {
    const session = fakeSession();
    session.settled = true;
    session.cost = cost;
    const el = render(StatusBar, {
      session: session as unknown as WasiSession<any, any>,
      program: 'go-swagger',
      done: 'generated in',
      privacy: '',
    });

    expect(words(el)).toBe('generated in 52ms · 3.0 MB');
  });
});

describe('DiagnosticsDrawer', () => {
  const rows: DiagnosticRow[] = [
    { severity: 'hint', message: 'consider a tag', code: 'H1' },
    { severity: 'warning', message: 'unused model', location: 'models/pet.go:12', code: 'W1' },
    { severity: 'error', message: 'bad ref', location: '#/definitions/Pet', code: 'E1' },
  ];

  const messages = (el: Element) => [...el.querySelectorAll('[role="option"] .msg')].map((m) => m.textContent);

  it('stays closed for hints and warnings, and opens by itself on an error', () => {
    const props = $state({ rows: rows.slice(0, 2), settled: true, onPick: () => {}, open: false });
    const el = render(DiagnosticsDrawer, props);

    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect([...el.querySelectorAll('.chip')].map(words)).toEqual(['1 warning', '1 hint']);

    props.rows = rows;
    flushSync();
    expect(props.open).toBe(true);
    expect(messages(el)).toEqual(['bad ref', 'unused model', 'consider a tag']);
  });

  it('filters by severity through the chips and binds shown', () => {
    const props = $state({ rows, settled: true, onPick: () => {}, shown: { error: true, warning: true, hint: true } });
    const el = render(DiagnosticsDrawer, props);

    click(el.querySelector('.chip.pg-pill-warning')!);
    expect(props.shown.warning).toBe(false);
    expect(messages(el)).toEqual(['bad ref', 'consider a tag']);

    click(el.querySelector('.chip.pg-pill-error')!);
    click(el.querySelector('.chip.pg-pill-hint')!);
    expect(words(el.querySelector('.empty')!)).toBe('All 3 are hidden by the filter above.');
  });

  it('browses with the arrow keys and picks with Enter or a click', () => {
    const onPick = vi.fn();
    const onBrowse = vi.fn();
    const props = $state({ rows, settled: true, onPick, onBrowse });
    const el = render(DiagnosticsDrawer, props);
    const list = el.querySelector('[role="listbox"]')!;
    const current = () => el.querySelector(`#${CSS.escape(list.getAttribute('aria-activedescendant')!)} .msg`)?.textContent;

    key(list, 'Home');
    key(list, 'ArrowDown');
    expect(current()).toBe('unused model');
    expect(onBrowse).toHaveBeenLastCalledWith(rows[1]);
    expect(el.querySelector('.pos')!.textContent).toBe('2/3');
    expect(onPick).not.toHaveBeenCalled();

    key(list, 'Enter');
    expect(onPick).toHaveBeenLastCalledWith(rows[1]);

    click(el.querySelectorAll('[role="option"]')[2]);
    expect(onPick).toHaveBeenLastCalledWith(rows[0]);
    expect(current()).toBe('consider a tag');

    // A new run drops the cursor.
    props.rows = [...rows];
    flushSync();
    expect(list.getAttribute('aria-activedescendant')).toBeNull();
    expect(el.querySelector('.pos')).toBeNull();
  });

  it('tells nothing run from nothing to report, and draws custom rows and tools', () => {
    const props = $state({
      rows: [] as DiagnosticRow[],
      settled: false,
      onPick: () => {},
      open: true,
      tools: text('track'),
      row: createRawSnippet((r: () => DiagnosticRow) => ({ render: () => `<b>${r().code}</b>` })),
    });
    const el = render(DiagnosticsDrawer, props);

    expect(words(el.querySelector('.empty')!)).toBe('Nothing run yet.');
    expect(words(el.querySelector('h2')!)).toBe('▾ Diagnostics — track');

    props.settled = true;
    flushSync();
    expect(words(el.querySelector('.empty')!)).toBe('Nothing to report.');

    props.rows = rows;
    flushSync();
    expect([...el.querySelectorAll('[role="option"] b')].map((b) => b.textContent)).toEqual(['E1', 'W1', 'H1']);
  });
});

describe('options', () => {
  it('binds a Toggle and calls onchange', () => {
    const onchange = vi.fn();
    const props = $state({ label: 'Scan models', help: 'also emit definitions', checked: false, onchange });
    const el = render(Toggle, props);
    const box = el.querySelector('input')!;

    click(box);
    expect(props.checked).toBe(true);
    expect(onchange).toHaveBeenCalledWith(true);
    expect(words(el)).toBe('Scan models also emit definitions');
  });

  it('binds a TextOption on input and calls onchange on commit', () => {
    const onchange = vi.fn();
    const props = $state({ label: 'Build tags', value: '', onchange });
    const el = render(TextOption, props);
    const input = el.querySelector('input')!;

    input.value = 'integration';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(props.value).toBe('integration');
    expect(onchange).not.toHaveBeenCalled();

    input.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(onchange).toHaveBeenCalledWith('integration');
  });

  it('binds a ChoiceOption over strings and labelled choices', () => {
    const props = $state({ label: 'Template', value: 'stratoscale', choices: [{ value: '', label: 'built-in' }, 'stratoscale'] });
    const el = render(ChoiceOption, props);
    const select = el.querySelector('select')!;

    expect([...select.options].map((o) => o.textContent)).toEqual(['built-in', 'stratoscale']);
    expect(select.value).toBe('stratoscale');

    select.value = '';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(props.value).toBe('');
  });

  it('lays out groups in OptionsPanel, with content after the grid', () => {
    const el = render(OptionsPanel, {
      label: 'Scanner options',
      children: createRawSnippet(() => ({ render: () => '<fieldset class="g">one</fieldset>' })),
      after: text('$ codescan'),
    });

    expect(el.querySelector('aside')!.getAttribute('aria-label')).toBe('Scanner options');
    expect(el.querySelector('.groups .g')).not.toBeNull();
    expect(words(el.querySelector('.after')!)).toBe('$ codescan');
  });

  it('titles an OptionGroup', () => {
    const el = render(OptionGroup, { title: 'Models', children: text('fields') });

    expect(words(el.querySelector('legend')!)).toBe('Models');
  });
});
