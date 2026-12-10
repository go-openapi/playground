import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { playgroundConfig } from '../src/lib/vite/index.js';
import { aliases } from './aliases.js';

export default defineConfig({
  ...playgroundConfig({
    port: 5180,
    plugins: [svelte({ configFile: fileURLToPath(new URL('../svelte.config.js', import.meta.url)) })],
  }),
  resolve: { alias: aliases },
});
