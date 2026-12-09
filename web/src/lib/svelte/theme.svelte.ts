// The app's light or dark theme. The app puts resolved on data-theme; the stylesheet holds the
// values of each theme once, with no prefers-color-scheme block, and "auto" is resolved here.

export type ThemeChoice = 'auto' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

/** A host page that sets its own light or dark mode. */
export type Site = {
  /** read returns the page's mode, or null on a page with none. */
  read(): Theme | null;
  /** watch calls changed each time the page may have switched mode. */
  watch(changed: () => void): void;
};

/**
 * relearn reads the mode of a Hugo site using the Relearn theme. Each Relearn variant sets
 * --BROWSER-theme to "dark" or "light", and the variant switcher changes data-r-theme-variant on
 * <html>. The app takes the mode and nothing else from the site.
 */
export const relearn: Site = {
  read() {
    if (typeof document === 'undefined') {
      return null;
    }
    const mode = getComputedStyle(document.documentElement).getPropertyValue('--BROWSER-theme').trim();

    return mode === 'dark' || mode === 'light' ? mode : null;
  },
  watch(changed) {
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') {
      return;
    }
    new MutationObserver(changed).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-r-theme-variant'],
    });
  },
};

/**
 * hostScheme returns the mode a CSS color-scheme value declares: "dark" or "only dark" gives dark,
 * "light" gives light, and "normal", "light dark" or "" give null.
 */
export function hostScheme(colorScheme: string): Theme | null {
  const words = colorScheme.split(/\s+/);
  const dark = words.includes('dark');
  const light = words.includes('light');
  if (dark === light) {
    return null;
  }

  return dark ? 'dark' : 'light';
}

/**
 * colorScheme reads the mode from the color-scheme of <html>, for a host page that declares one.
 * It watches the attributes of <html> and changes in <head>, where a theme switch swaps a
 * stylesheet.
 */
export const colorScheme: Site = {
  read() {
    return typeof document === 'undefined' ? null : hostScheme(getComputedStyle(document.documentElement).colorScheme);
  },
  watch(changed) {
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') {
      return;
    }
    new MutationObserver(changed).observe(document.documentElement, { attributes: true });
    new MutationObserver(changed).observe(document.head, { childList: true, subtree: true, attributes: true });
  },
};

/** A page without a mode of its own: the reader always chooses. */
export const noSite: Site = {
  read: () => null,
  watch: () => {},
};

export type ThemeOptions = {
  /** localStorage key for the reader's choice. Apps on one origin that share it share the choice. */
  storageKey?: string;
  /** The host page to follow. Default relearn. */
  site?: Site;
};

function stored(key: string): ThemeChoice {
  try {
    const saved = localStorage.getItem(key);
    if (saved === 'light' || saved === 'dark' || saved === 'auto') {
      return saved;
    }
  } catch {
    // Storage is disabled: use auto, and do not remember the choice.
  }

  return 'auto';
}

function systemPrefersDark(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * createTheme returns the app's theme. On a page that sets its own mode, such as a Relearn doc
 * site, the theme follows the page and followsSite is true: hide the theme toggle there. Elsewhere
 * the reader picks light, dark or auto, and the choice is saved in localStorage.
 */
export function createTheme(options: ThemeOptions = {}) {
  const key = options.storageKey ?? 'go-openapi-playground-theme';
  const site = options.site ?? relearn;

  let siteMode = $state<Theme | null>(site.read());
  const followsSite = siteMode !== null;
  if (followsSite) {
    site.watch(() => {
      siteMode = site.read() ?? siteMode;
    });
  }

  let choice = $state<ThemeChoice>(stored(key));
  let systemDark = $state(systemPrefersDark());

  // Kept current even while a choice is set, so a switch back to auto shows the system's mode.
  if (typeof matchMedia === 'function') {
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
      systemDark = e.matches;
    });
  }

  return {
    get choice(): ThemeChoice {
      return choice;
    },

    get followsSite(): boolean {
      return followsSite;
    },

    /** light or dark, never auto: the stylesheet has no auto theme. */
    get resolved(): Theme {
      if (siteMode !== null) {
        return siteMode;
      }
      if (choice === 'auto') {
        return systemDark ? 'dark' : 'light';
      }

      return choice;
    },

    set(next: ThemeChoice) {
      choice = next;
      try {
        localStorage.setItem(key, next);
      } catch {
        // See stored().
      }
    },

    /** Moves to the next choice: auto, light, dark, auto. */
    cycle() {
      this.set(choice === 'auto' ? 'light' : choice === 'light' ? 'dark' : 'auto');
    },
  };
}

export type ThemeStore = ReturnType<typeof createTheme>;
