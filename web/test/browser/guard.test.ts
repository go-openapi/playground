// The host-theme guard in base.css, against rules of the kind Relearn writes: unlayered, on bare
// elements, loaded before the library's stylesheets.

import '@go-openapi/playground/styles/tokens.css';
import '@go-openapi/playground/styles/base.css';

import { afterAll, beforeAll, expect, test } from 'vitest';

let theme: HTMLStyleElement;
let component: HTMLStyleElement;
let root: HTMLElement;

beforeAll(() => {
  // The theme's sheet comes first, as a doc page links it in <head> before the playground's.
  theme = document.createElement('style');
  theme.textContent = `
    pre:not(.mermaid) { margin: 24px 0; padding: 16px; background-color: rgb(43, 43, 43); border: 1px solid red; }
    blockquote { margin: 24px 0; padding-left: 13px; border-left: 4px solid red; }
    hr { margin: 24px 0; }
  `;
  document.head.prepend(theme);

  // A component's scoped rule, as Svelte compiles it: one class on the element, loaded after base.css.
  component = document.createElement('style');
  component.textContent = 'pre.scoped { padding: 4px 8px; }';
  document.head.append(component);

  root = document.createElement('div');
  root.className = 'pg-root';
  root.innerHTML = '<pre class="bare">x</pre><pre class="scoped">x</pre><blockquote>x</blockquote><hr>'
    + '<button class="pg-pill pg-pill-error">2 errors</button><button class="plain">Run</button>';
  document.body.append(root);
});

afterAll(() => {
  root.remove();
  theme.remove();
  component.remove();
});

const style = (selector: string) => getComputedStyle(root.querySelector(selector)!);

test("a bare pre drops the theme's code-block style", () => {
  const pre = style('pre.bare');

  expect(pre.marginTop).toBe('0px');
  expect(pre.paddingTop).toBe('0px');
  expect(pre.borderTopWidth).toBe('0px');
  expect(pre.backgroundColor).toBe('rgba(0, 0, 0, 0)');
  expect(pre.fontFamily).toContain('monospace');
});

test("a component's scoped pre rule still applies", () => {
  expect(style('pre.scoped').paddingTop).toBe('4px');
  expect(style('pre.scoped').marginTop).toBe('0px');
});

test('blockquote and hr drop the theme margins', () => {
  expect(style('blockquote').marginTop).toBe('0px');
  expect(style('blockquote').borderLeftWidth).toBe('0px');
  expect(style('hr').marginTop).toBe('8px');
});

test('a pill on a button keeps its colours over the button rule', () => {
  const pill = style('button.pg-pill');
  const plain = style('button.plain');

  expect(pill.backgroundColor).not.toBe(plain.backgroundColor);
  expect(pill.color).not.toBe(plain.color);
  expect(pill.height).toBe('20px');
});
