// Builds demo/public/echoplay.wasm when it is missing: the /worker tests run it.
// Rebuild it after changing demo/cmd/echoplay with `npm run demo:wasm`.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const echoplayWasm = fileURLToPath(new URL('../demo/public/echoplay.wasm', import.meta.url));

export default function setup() {
  if (existsSync(echoplayWasm)) {
    return;
  }

  try {
    execFileSync('go', ['build', '-trimpath', '-ldflags=-s -w', '-o', echoplayWasm, './demo/cmd/echoplay'], {
      cwd: fileURLToPath(new URL('../..', import.meta.url)),
      env: { ...process.env, GOOS: 'wasip1', GOARCH: 'wasm' },
      stdio: 'inherit',
    });
  } catch (err) {
    throw new Error(`could not build ${echoplayWasm}: install Go, or run \`npm run demo:wasm\` (${String(err)})`);
  }
}
