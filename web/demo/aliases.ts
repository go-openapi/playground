import { fileURLToPath } from 'node:url';

// The demo imports the library by its published name. These aliases point that name at the
// sources, so the demo and the browser tests always run the code in this checkout.
const lib = (path: string) => fileURLToPath(new URL(`../src/lib/${path}`, import.meta.url));

export const aliases = {
  '@go-openapi/playground/core': lib('core/index.ts'),
  '@go-openapi/playground/worker': lib('worker/index.ts'),
  '@go-openapi/playground/svelte': lib('svelte/index.ts'),
  '@go-openapi/playground/styles': lib('styles'),
  '@go-openapi/playground/components/diff': lib('components/diff/index.ts'),
  '@go-openapi/playground/components': lib('components/index.ts'),
};
