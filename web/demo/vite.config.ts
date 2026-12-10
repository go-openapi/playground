import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// The demo imports the library by its published name; this alias points that name at the sources,
// so the demo always runs the code in this checkout.
const lib = (path: string) => fileURLToPath(new URL(`../src/lib/${path}`, import.meta.url));

export default defineConfig({
  base: './',
  plugins: [svelte({ configFile: fileURLToPath(new URL('../svelte.config.js', import.meta.url)) })],
  resolve: {
    alias: {
      '@go-openapi/playground/core': lib('core/index.ts'),
      '@go-openapi/playground/worker': lib('worker/index.ts'),
      '@go-openapi/playground/svelte': lib('svelte/index.ts'),
      '@go-openapi/playground/styles': lib('styles'),
      '@go-openapi/playground/components/diff': lib('components/diff/index.ts'),
      '@go-openapi/playground/components': lib('components/index.ts'),
    },
  },
  server: { port: 5180, open: false },
  build: { target: 'es2022' },
  worker: { format: 'es' },
});
