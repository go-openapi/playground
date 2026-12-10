// The Vite settings the three playgrounds share. Node only: import it from vite.config.ts.

import type { PluginOption, UserConfig } from 'vite';

/** The entry pair's names in the build, as the Hugo shortcode links them. */
export const entryScript = 'assets/playground.js';
export const entryStyle = 'assets/playground.css';

export type PlaygroundConfigOptions = {
  /** The dev server's port. */
  port: number;
  /** Directories outside the app that the dev server may read, such as examples kept elsewhere in the repo. */
  fsAllow?: string[];
  /** Raises Vite's chunk size warning, in kB, for a large chunk behind a dynamic import. */
  chunkSizeWarningLimit?: number;
  /** The app's plugins, usually [svelte()]. */
  plugins?: PluginOption[];
};

/**
 * playgroundConfig returns the Vite config of a playground embedded in a Hugo page:
 *
 *   - base './', so the build works under any site path;
 *   - fixed names for the entry pair, entryScript and entryStyle, so the shortcode writes a
 *     <script> and a <link> without reading a manifest. Other chunks and assets keep their hash;
 *   - target es2022, and ES module workers.
 *
 * Spread it and add the rest:
 *
 *     export default defineConfig({ ...playgroundConfig({ port: 5174, plugins: [svelte()] }) });
 */
export function playgroundConfig(options: PlaygroundConfigOptions): UserConfig {
  const { port, fsAllow, chunkSizeWarningLimit, plugins = [] } = options;

  return {
    base: './',
    plugins,
    server: { port, open: false, ...(fsAllow ? { fs: { allow: fsAllow } } : {}) },
    build: {
      target: 'es2022',
      assetsDir: 'assets',
      ...(chunkSizeWarningLimit ? { chunkSizeWarningLimit } : {}),
      rolldownOptions: {
        output: {
          entryFileNames: entryScript,
          assetFileNames: assetName,
        },
      },
    },
    worker: { format: 'es' },
  };
}

/**
 * assetName gives the entry's stylesheet its fixed name. Vite names that stylesheet after the
 * HTML entry, index.css. A lazy chunk's stylesheet keeps its hash: the entry fetches it by the
 * name in the bundle.
 */
export function assetName(info: { names?: readonly string[] }): string {
  return info.names?.includes('index.css') ? entryStyle : 'assets/[name]-[hash][extname]';
}
