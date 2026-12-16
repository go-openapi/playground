// Toolbar at the widths a doc page gives it: the brand stays on one line and no control spills past
// the bar's right edge.

import '@go-openapi/playground/styles/tokens.css';
import '@go-openapi/playground/styles/base.css';

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, test } from 'vitest';
import BusyToolbar from './fixtures/BusyToolbar.svelte';

let host: HTMLElement;
let app: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (app) {
    unmount(app);
  }
  host.remove();
});

function render(width: number) {
  host = document.createElement('div');
  host.style.width = `${width}px`;
  document.body.append(host);
  app = mount(BusyToolbar, { target: host });
  flushSync();

  const bar = host.querySelector('header')!;
  return {
    bar,
    brand: host.querySelector('h1')!,
    tag: host.querySelector('hgroup p')!,
    spill: () => {
      const edge = bar.getBoundingClientRect().right;
      return [...bar.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().right > edge + 0.5).map((b) => b.textContent);
    },
  };
}

test.each([1400, 1000, 820, 600, 360])('at %i px the brand keeps one line and every control fits', (width) => {
  const { brand, spill } = render(width);

  expect(brand.getClientRects()).toHaveLength(1);
  expect(brand.getBoundingClientRect().height).toBeLessThan(20);
  expect(spill()).toEqual([]);
});

test('with room for everything the bar keeps its single-row height', () => {
  const { bar } = render(1400);

  expect(bar.getBoundingClientRect().height).toBe(44);
});

test('a segmented group on one row is as tall as its buttons', () => {
  render(1400);
  const group = host.querySelector('.pg-segmented')!;

  expect(group.getBoundingClientRect().height).toBe(group.querySelector('button')!.getBoundingClientRect().height);
});

test("the tag hides when the bar is narrow, whatever the window's width", () => {
  expect(getComputedStyle(render(1400).tag).display).not.toBe('none');
  host.remove();
  unmount(app!);
  app = undefined;
  expect(getComputedStyle(render(500).tag).display).toBe('none');
});
