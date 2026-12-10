import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { aliases } from './demo/aliases.js';

export default defineConfig({
  plugins: [svelte()],
  // Svelte's browser build: the server build has no mount().
  resolve: { conditions: ['browser'] },
  test: {
    globalSetup: ['./test/global-setup.ts'],
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
          exclude: ['test/browser/**'],
        },
      },
      {
        // The demo app in headless Chromium, running echoplay.wasm in a real worker.
        extends: true,
        publicDir: 'demo/public',
        resolve: { alias: aliases },
        test: {
          name: 'browser',
          include: ['test/browser/**/*.test.ts'],
          testTimeout: 30_000,
          expect: { poll: { timeout: 10_000 } },
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
            viewport: { width: 1200, height: 650 },
          },
        },
      },
    ],
  },
});
