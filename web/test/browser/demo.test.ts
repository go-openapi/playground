// The demo app in headless Chromium: echoplay.wasm runs in a real module worker, through the real
// WASI shim, with the real styles. Each test mounts a fresh app, so each one starts a new worker.

import '@go-openapi/playground/styles/tokens.css';
import '@go-openapi/playground/styles/base.css';
import '@go-openapi/playground/styles/page.css';

import { mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import App from '../../demo/src/App.svelte';

let host: HTMLElement;
let app: ReturnType<typeof mount>;
let seen: string[];
let watch: MutationObserver;

beforeEach(() => {
  localStorage.clear();
  host = document.createElement('div');
  host.className = 'pg-page';
  host.style.height = '600px';
  document.body.append(host);

  // Records each line Booting and the status bar show while running, in order, without repeats.
  seen = [];
  watch = new MutationObserver(() => {
    for (const el of host.querySelectorAll('.boot .line, footer .live')) {
      const text = el.textContent?.trim() ?? '';
      if (text && seen.at(-1) !== text) {
        seen.push(text);
      }
    }
  });
  watch.observe(host, { subtree: true, childList: true, characterData: true });

  app = mount(App, { target: host, props: { wasmUrl: new URL('/echoplay.wasm', location.href).href, dataset: {} } });
});

afterEach(() => {
  watch.disconnect();
  unmount(app);
  host.remove();
});

const status = () => page.getByRole('contentinfo');
const output = () => host.querySelector('pre')?.textContent ?? '';
const drawer = () => page.getByRole('listbox');
const envelope = () => JSON.parse(output()) as { args: string[]; files: { path: string; lines: number }[] };

async function settled() {
  await expect.poll(() => /ran in|failed/.test(status().element().textContent ?? '')).toBe(true);
}

async function option(label: string) {
  if (!host.querySelector('aside')) {
    await userEvent.click(page.getByRole('button', { name: 'Options' }));
  }

  return page.getByRole('complementary').getByLabelText(label, { exact: false });
}

test('first run shows each phase, then the result and its cost', async () => {
  await settled();

  expect(seen).toEqual(expect.arrayContaining(['Fetching echoplay…', 'Compiling echoplay…', 'Running…']));
  expect(seen.indexOf('Compiling echoplay…')).toBeLessThan(seen.lastIndexOf('Running…'));
  expect(envelope().files.map((f) => f.path)).toEqual(['main.go', 'pkg/notes.txt']);

  const done = status().getByText(/^ran in /);
  await expect.element(done).toBeVisible();
  const breakdown = done.element().getAttribute('title') ?? '';
  expect(breakdown).toMatch(/^fetch and compile \d+ms \(once per visit\)/m);
  expect(breakdown).toMatch(/^\s+start-up \d+ms$/m); // run, less the guest's timings
  expect(breakdown).toMatch(/^\s+list /m); // echoplay's own timing, from the envelope
  expect(status().element().querySelector('[title^="peak"]')).not.toBeNull();
});

test('an edit runs again with the new text, and the module stays compiled', async () => {
  await settled();
  expect(envelope().files[0].lines).toBe(3);

  await userEvent.click(page.getByRole('textbox', { name: 'main.go' }));
  // The text ends with a newline: Ctrl+End lands on the empty fourth line.
  await userEvent.keyboard('{Control>}{End}{/Control}// one more line');

  await expect.poll(() => envelope().files[0].lines).toBe(4);
  await expect.element(page.getByRole('tablist', { name: 'Files' }).getByRole('tab', { name: /^main\.go/ })).toHaveTextContent('4');
  expect(status().getByText(/^ran in /).element().getAttribute('title')).toMatch(/fetch and compile: already done/);
});

test('an edit during a slow run queues one more run, which answers the latest text', async () => {
  await settled();
  const sleep = await option('Sleep');
  await userEvent.fill(sleep, '1s');
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => output()).toMatch(/"1s"/);

  await userEvent.click(page.getByRole('button', { name: 'Run' }));
  await expect.element(page.getByRole('button', { name: 'Run' })).toBeDisabled();
  await userEvent.click(page.getByRole('textbox', { name: 'main.go' }));
  await userEvent.keyboard('{Control>}{End}{/Control}a{Enter}b');

  await expect.poll(() => envelope().files[0].lines, { timeout: 15_000 }).toBe(5);
  await expect.element(page.getByRole('button', { name: 'Run' })).toBeEnabled();
});

test('exit 1 shows the stderr, keeps the last result and opens the drawer', async () => {
  await settled();
  const before = output();

  await userEvent.click(await option('Fail'));
  await expect.element(status().getByText('failed')).toBeVisible();

  const error = 'echoplay: failing as asked by -fail';
  expect(status().getByText('failed').element().getAttribute('title')).toBe(error);
  await expect.element(drawer().getByRole('option').first()).toHaveTextContent(error);
  expect(output()).toBe(before); // the demo sets keepResultOnError
});

test('a truncated envelope fails the run', async () => {
  await settled();

  await userEvent.click(await option('Truncate'));
  await expect.element(status().getByText('failed')).toBeVisible();
  expect(status().getByText('failed').element().getAttribute('title'))
    .toBe('echoplay exited with code 0 and wrote no result');
});

test('-alloc raises the memory in the status bar', async () => {
  await settled();
  const peak = () => Number(/([\d.]+) MB/.exec(status().element().querySelector('[title^="peak"]')?.textContent ?? '')?.[1]);
  const small = peak();

  await userEvent.selectOptions(await option('Allocate'), '64');
  await expect.poll(() => envelope().args).toContain('64');
  expect(peak()).toBeGreaterThan(small + 60);
});

test('picking a diagnostic moves the cursor to its line', async () => {
  await settled();
  await userEvent.click(page.getByRole('button', { name: /Diagnostics/ }));

  const row = drawer().getByRole('option', { name: /main\.go:3/ });
  await userEvent.click(row);
  await expect.poll(() => host.querySelector('.cm-activeLine')?.textContent).toBe('func main() {}');
});

test('an info row ranks before hints, and its chip hides it', async () => {
  await settled();
  await userEvent.click(page.getByRole('button', { name: /Diagnostics/ }));

  await expect.element(drawer().getByRole('option').first()).toHaveTextContent('echoplay listed 2 files');
  await userEvent.click(page.getByRole('button', { name: '1 info' }));
  await expect.poll(() => drawer().getByRole('option').all().length).toBe(2); // the two odd files
  await expect.element(drawer().getByRole('option').first()).toHaveTextContent('main.go:3');
});

test('the panes stack below 720 px of their own width', async () => {
  await settled();
  const separator = () => host.querySelector('.split > [role="separator"]')?.getAttribute('aria-orientation');
  expect(separator()).toBe('vertical');

  host.style.width = '600px';
  await expect.poll(separator).toBe('horizontal');
});

test('the output tabs carry a control at their right end, outside the tablist', async () => {
  await settled();
  const tablist = page.getByRole('tablist', { name: 'Output' }).element();
  const pill = tablist.parentElement?.querySelector('.end .pg-pill');

  expect(pill?.textContent).toBe('2 files');
  expect(tablist.contains(pill ?? null)).toBe(false);
});
