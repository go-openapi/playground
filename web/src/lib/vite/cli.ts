#!/usr/bin/env node
// playground-pack copies a playground build and its .wasm into a Hugo site's static tree.
//
//     playground-pack --wasm public/genspec-wasi.wasm --to ../hugo/themes/codescan-static/playground
//
// See pack for what it replaces and keeps.

import { parseArgs } from 'node:util';
import { humanBytes } from '../core/format.js';
import { pack } from './pack.js';

const usage = 'usage: playground-pack --wasm <file> --to <dir> [--app <dir>] [--as <name>]';

async function main(argv: string[]): Promise<number> {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        wasm: { type: 'string' },
        to: { type: 'string' },
        app: { type: 'string' },
        as: { type: 'string' },
        help: { type: 'boolean', short: 'h' },
      },
    }));
  } catch (err) {
    console.error(`playground-pack: ${(err as Error).message}\n${usage}`);

    return 2;
  }
  if (values.help) {
    console.log(usage);

    return 0;
  }
  if (!values.wasm || !values.to) {
    console.error(`playground-pack: --wasm and --to are required\n${usage}`);

    return 2;
  }

  try {
    const files = await pack({ wasm: values.wasm, to: values.to, app: values.app, as: values.as });
    console.log(`playground pack -> ${values.to}`);
    for (const f of files) {
      console.log(`  ${f.path}  ${humanBytes(f.bytes)}`);
    }
  } catch (err) {
    console.error(`playground-pack: ${(err as Error).message}`);

    return 1;
  }

  return 0;
}

process.exitCode = await main(process.argv.slice(2));
