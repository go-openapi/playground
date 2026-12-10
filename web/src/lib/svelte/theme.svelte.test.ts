import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTheme, hostScheme, noSite, type Site, type Theme } from './theme.svelte.js';

// The store reads matchMedia and localStorage when it is created, so each test sets them first.
function world({ dark = false, saved = null as string | null } = {}) {
  const writes: [string, string][] = [];
  vi.stubGlobal('matchMedia', () => ({ matches: dark, addEventListener: () => {} }));
  vi.stubGlobal('localStorage', {
    getItem: () => saved,
    setItem: (k: string, v: string) => writes.push([k, v]),
  });

  return writes;
}

describe('createTheme on a page without a mode', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves auto from the system', () => {
    world({ dark: true });
    expect(createTheme({ site: noSite }).resolved).toBe('dark');

    world({ dark: false });
    expect(createTheme({ site: noSite }).resolved).toBe('light');
  });

  it('lets a choice override the system', () => {
    world({ dark: true });
    const theme = createTheme({ site: noSite });

    theme.set('light');
    expect(theme.resolved).toBe('light');
    theme.set('dark');
    expect(theme.resolved).toBe('dark');
  });

  it('restores a saved choice and ignores a saved value that is not one', () => {
    world({ dark: true, saved: 'light' });
    expect(createTheme({ site: noSite }).resolved).toBe('light');

    world({ saved: 'chartreuse' });
    expect(createTheme({ site: noSite }).choice).toBe('auto');
  });

  it('saves the choice under the storage key', () => {
    const writes = world();
    createTheme({ site: noSite, storageKey: 'echoplay-theme' }).set('dark');
    createTheme({ site: noSite }).set('light');

    expect(writes).toEqual([['echoplay-theme', 'dark'], ['go-openapi-playground-theme', 'light']]);
  });

  it('cycles auto, light, dark, auto', () => {
    world();
    const theme = createTheme({ site: noSite });
    const seen = [theme.choice];
    for (let i = 0; i < 3; i++) {
      theme.cycle();
      seen.push(theme.choice);
    }

    expect(seen).toEqual(['auto', 'light', 'dark', 'auto']);
  });

  it('still works when storage throws', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }));
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('denied'); },
    });
    const theme = createTheme({ site: noSite });

    expect(theme.choice).toBe('auto');
    expect(() => theme.set('dark')).not.toThrow();
    expect(theme.resolved).toBe('dark');
  });
});

// A page with a mode of its own, switched by the test.
function site(mode: Theme | null) {
  let changed = () => {};
  const page: Site & { mode: Theme | null; switchTo(next: Theme): void } = {
    mode,
    read: () => page.mode,
    watch: (fn) => { changed = fn; },
    switchTo(next) {
      page.mode = next;
      changed();
    },
  };

  return page;
}

describe('createTheme on a page with its own mode', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("takes the page's mode over the system and a saved choice", () => {
    world({ dark: false, saved: 'light' });
    const theme = createTheme({ site: site('dark') });

    expect(theme.followsSite).toBe(true);
    expect(theme.resolved).toBe('dark');
  });

  it('follows the page when it switches', () => {
    world();
    const page = site('light');
    const theme = createTheme({ site: page });

    page.switchTo('dark');
    expect(theme.resolved).toBe('dark');
    page.switchTo('light');
    expect(theme.resolved).toBe('light');
  });

  it('lets the reader choose when the page has no mode', () => {
    world({ dark: true });
    const theme = createTheme({ site: site(null) });

    expect(theme.followsSite).toBe(false);
    expect(theme.resolved).toBe('dark');
  });
});

describe('hostScheme', () => {
  it('reads one mode, or none', () => {
    expect(hostScheme('dark')).toBe('dark');
    expect(hostScheme('only dark')).toBe('dark');
    expect(hostScheme('light')).toBe('light');
    expect(hostScheme('normal')).toBeNull();
    expect(hostScheme('light dark')).toBeNull();
    expect(hostScheme('')).toBeNull();
  });
});
