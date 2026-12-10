import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isBaseEnvelope, type BaseEnvelope } from '../core/envelope.js';
import type { Progress, WorkerMessage } from '../core/types.js';
import { runCommand } from './exec.js';
import { dir } from './fs.js';
import { ModuleCache, type Fetch } from './modules.js';
import { failure, handle, serve, type Handler, type WorkerScope } from './serve.js';
import { echoplayWasm } from '../../../test/global-setup.js';

// echoplay.wasm is built by test/global-setup.ts. It is served here from disk, under this URL.
const wasmUrl = 'https://example.test/echoplay.wasm';
const bytes = readFileSync(echoplayWasm);

const served: Fetch = async (url) => (url === wasmUrl
  ? new Response(bytes, { headers: { 'content-length': String(bytes.byteLength) } })
  : new Response('not here', { status: 404, statusText: 'Not Found' }));

type Echo = BaseEnvelope & { args: string[]; files: { path: string; bytes: number; lines: number }[] };

function isEcho(v: unknown): v is Echo {
  return isBaseEnvelope(v) && Array.isArray((v as Echo).files) && Array.isArray((v as Echo).args);
}

type Request = { files: [string, string][]; flags: string[] };

const echo: Handler<Request, Echo> = async (request, ctx) => {
  const src = await ctx.time('prepare', () => dir('/src', request.files));
  const r = await ctx.exec({ wasm: wasmUrl, args: ['echoplay', ...request.flags], preopens: [src] });
  const envelope = r.json(isEcho);
  if (!envelope) {
    throw failure('echoplay', r);
  }

  return envelope;
};

const tree: [string, string][] = [['main.go', 'package main\n\nfunc main() {}\n'], ['pkg/a.txt', 'é']];

// unreachable.wasm: exports memory and a _start that executes `unreachable`.
const unreachable = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  0x01, 0x04, 0x01, 0x60, 0x00, 0x00,
  0x03, 0x02, 0x01, 0x00,
  0x05, 0x03, 0x01, 0x00, 0x01,
  0x07, 0x13, 0x02, 0x06, 0x5f, 0x73, 0x74, 0x61, 0x72, 0x74, 0x00, 0x00, 0x06, 0x6d, 0x65, 0x6d, 0x6f, 0x72, 0x79, 0x02, 0x00,
  0x0a, 0x05, 0x01, 0x03, 0x00, 0x00, 0x0b,
]);

describe('runCommand on echoplay.wasm', () => {
  const module = new WebAssembly.Module(bytes);

  it('mounts the files and reads the envelope', async () => {
    const { result, cost } = await runCommand(module, { wasm: '', args: ['echoplay'], preopens: [dir('/src', tree)] });

    expect(result.exitCode).toBe(0);
    expect(result.json(isEcho)?.files).toEqual([
      { path: 'main.go', bytes: 29, lines: 3 },
      { path: 'pkg/a.txt', bytes: 2, lines: 1 },
    ]);
    expect(cost.memoryBytes).toBeGreaterThan(0);
  });

  it('passes the exit code and stderr of a failed command', async () => {
    const { result } = await runCommand(module, { wasm: '', args: ['echoplay', '-fail'] });

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('-fail');
    expect(failure('echoplay', result).message).toBe(result.stderr.trim());
  });

  it('keeps a last line without a newline, and returns null for a truncated envelope', async () => {
    const { result } = await runCommand(module, { wasm: '', args: ['echoplay', '-truncate'], preopens: [dir('/src', tree)] });

    expect(result.exitCode).toBe(0);
    expect(result.stdout.startsWith('{')).toBe(true);
    expect(result.json(isEcho)).toBeNull();
    expect(failure('echoplay', result).message).toBe('echoplay exited with code 0 and wrote no result');
  });

  it('measures memory growth', async () => {
    const small = await runCommand(module, { wasm: '', args: ['echoplay'], preopens: [dir('/src', tree)] });
    const large = await runCommand(module, { wasm: '', args: ['echoplay', '-alloc', '64'], preopens: [dir('/src', tree)] });

    expect(large.cost.memoryBytes - small.cost.memoryBytes).toBeGreaterThanOrEqual(64 << 20);
  });

  it('returns a trap instead of throwing', async () => {
    const { result } = await runCommand(new WebAssembly.Module(unreachable), { wasm: '', args: ['x'] });

    expect(result.exitCode).toBe(-1);
    expect(result.trap).toMatch(/unreachable/);
    expect(failure('x', result).message).toMatch(/^x crashed: .*unreachable/);
  });
});

describe('handle', () => {
  it('replies with the value and its cost, and compiles once', async () => {
    const modules = new ModuleCache(served);
    const progress: Progress[] = [];
    const first = await handle(echo, { files: tree, flags: [] }, modules, (p) => progress.push(p));
    const second = await handle(echo, { files: tree, flags: [] }, modules, () => {});

    expect(first.ok).toBe(true);
    if (!first.ok || !second.ok) {
      return;
    }
    expect(first.value.files).toHaveLength(2);
    expect(first.value.timings?.map((t) => t.name)).toEqual(['list']);
    expect(first.cost.compileMs).toBeGreaterThan(0);
    expect(second.cost.compileMs).toBe(0);
    expect(first.cost.steps.map((s) => s.name)).toEqual(['prepare']);
    expect(first.cost.wallMs).toBeGreaterThanOrEqual(first.cost.runMs);
    expect(progress.map((p) => p.phase)).toEqual(expect.arrayContaining(['fetching', 'compiling', 'running']));
    expect(progress.at(-1)?.phase).toBe('running');
    const fetched = progress.filter((p) => p.phase === 'compiling')[0];
    expect(fetched).toEqual({ phase: 'compiling', received: bytes.byteLength, total: bytes.byteLength });
  });

  it('replies with the failure of the command', async () => {
    const reply = await handle(echo, { files: tree, flags: ['-fail'] }, new ModuleCache(served), () => {});

    expect(reply).toMatchObject({ ok: false, error: 'echoplay: failing as asked by -fail' });
  });

  it('replies with a fetch failure, and retries the fetch next time', async () => {
    let calls = 0;
    const flaky: Fetch = async (url) => (++calls === 1 ? new Response('', { status: 503, statusText: 'Unavailable' }) : served(url));
    const modules = new ModuleCache(flaky);

    const failed = await handle(echo, { files: tree, flags: [] }, modules, () => {});
    const retried = await handle(echo, { files: tree, flags: [] }, modules, () => {});

    expect(failed).toMatchObject({ ok: false, error: `could not fetch ${wasmUrl} (503 Unavailable)` });
    expect(retried.ok).toBe(true);
  });
});

describe('serve', () => {
  it('posts progress, then the reply', async () => {
    const posted: WorkerMessage<Echo>[] = [];
    const scope: WorkerScope = { onmessage: null, postMessage: (m) => posted.push(m as WorkerMessage<Echo>) };
    serve(echo, { scope, fetch: served });

    scope.onmessage?.({ data: { files: tree, flags: [] } } as MessageEvent);
    await expect.poll(() => posted.at(-1)?.kind, { timeout: 5000 }).toBe('done');

    expect(posted.slice(0, -1).every((m) => m.kind === 'progress')).toBe(true);
    const done = posted.at(-1);
    expect(done?.kind === 'done' && done.reply.ok).toBe(true);
  });
});
