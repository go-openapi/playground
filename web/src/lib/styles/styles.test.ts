import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
const tokens = read('tokens.css');
const base = read('base.css');
const page = read('page.css');

// block returns the declarations inside the rule whose selector is given, up to its closing brace.
function block(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThanOrEqual(0);

  return css.slice(start, css.indexOf('}', start));
}

const declared = (css: string) => new Set([...css.matchAll(/(--pg-[\w-]+)\s*:/g)].map((m) => m[1]));
// topLevel splits a selector list on the commas outside parentheses.
const topLevel = (selector: string) => selector.replace(/\([^)]*\)/g, (m) => m.replace(/,/g, ' ')).split(',');
const used = (css: string) => new Set([...css.matchAll(/var\((--pg-[\w-]+)/g)].map((m) => m[1]));

describe('tokens.css', () => {
  const light = declared(block(tokens, '.pg-root'));
  const dark = declared(block(tokens, '.pg-root[data-theme="dark"]'));

  it('gives the dark theme only names the light theme declares', () => {
    expect([...dark].filter((name) => !light.has(name))).toEqual([]);
  });

  it('gives every colour a dark value', () => {
    const colours = [...light].filter((name) => /^#/.test(block(tokens, '.pg-root').split(`${name}:`)[1].trim()));

    expect(colours.filter((name) => !dark.has(name))).toEqual([]);
  });
});

describe('base.css and page.css', () => {
  it('use only variables tokens.css declares', () => {
    const all = declared(tokens);

    expect([...used(base), ...used(page), ...used(tokens)].filter((name) => !all.has(name))).toEqual([]);
  });

  it('scope every base.css rule to .pg-root', () => {
    const selectors = [...base.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)]
      .map((m) => m[1].trim())
      .filter((s) => !s.startsWith('@'));

    expect(selectors.filter((s) => topLevel(s).some((part) => !part.trim().startsWith('.pg-root')))).toEqual([]);
  });

  it('keeps buttons and inputs outside any layer, where Relearn cannot reset them', () => {
    // Relearn sets `button { padding: 0 }` unlayered, which beats every layered rule.
    const layered = base.slice(0, base.lastIndexOf('}', base.indexOf('Host-theme guard')));

    expect(layered).not.toMatch(/:where\(button/);
    expect(base).toMatch(/\n\.pg-root :where\(button, \.pg-btn\) \{/);
  });

  it('puts the host-theme guard outside any layer, before the button and input rules', () => {
    // The guard and the button rule share specificity (0,1,0): the later one wins.
    const guard = base.indexOf('all: revert-layer;');
    const layersEnd = base.lastIndexOf('}', base.indexOf('Host-theme guard'));

    expect(guard).toBeGreaterThan(layersEnd);
    expect(guard).toBeLessThan(base.indexOf('\n.pg-root :where(button, .pg-btn) {'));
    expect(guard).toBeLessThan(base.indexOf('\n.pg-root input[type="text"],\n.pg-root select {'));
  });
});
