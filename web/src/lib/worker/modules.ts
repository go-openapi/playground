import { expectedBytes } from '../core/format.js';
import type { Progress } from '../core/types.js';

/** How often a fetch reports progress: every 256 KB received. */
const reportEvery = 256 * 1024;

export type Fetch = (url: string) => Promise<Response>;

/**
 * ModuleCache compiles each .wasm once per worker and keeps the compiled module.
 *
 * A WASI command runs once and ends at proc_exit, so every run needs a new instance; the compiled
 * module is the part worth keeping. Compiling streams: it starts while the bytes still arrive.
 */
export class ModuleCache {
  readonly #fetch: Fetch;
  readonly #modules = new Map<string, Promise<WebAssembly.Module>>();

  constructor(fetchImpl: Fetch = (url) => fetch(url)) {
    this.#fetch = fetchImpl;
  }

  /**
   * load returns the module at url and how long fetching and compiling took, or zero when the
   * cache already held it. A failed load is not cached: the next call tries again.
   */
  async load(url: string, report: (p: Progress) => void): Promise<{ module: WebAssembly.Module; compileMs: number }> {
    const cached = this.#modules.get(url);
    if (cached) {
      return { module: await cached, compileMs: 0 };
    }

    const started = performance.now();
    const loading = this.#compile(url, report);
    this.#modules.set(url, loading);
    try {
      const module = await loading;

      return { module, compileMs: performance.now() - started };
    } catch (err) {
      this.#modules.delete(url);
      throw err;
    }
  }

  async #compile(url: string, report: (p: Progress) => void): Promise<WebAssembly.Module> {
    const response = await this.#fetch(url);
    if (!response.ok || !response.body) {
      throw new Error(`could not fetch ${url} (${response.status} ${response.statusText})`.trim());
    }

    const total = expectedBytes(response.headers);
    let received = 0;
    let reported = 0;
    const counting = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        received += chunk.byteLength;
        if (received - reported >= reportEvery) {
          reported = received;
          report({ phase: 'fetching', received, total });
        }
        controller.enqueue(chunk);
      },
      flush() {
        report({ phase: 'compiling', received, total });
      },
    });

    report({ phase: 'fetching', received: 0, total });
    const counted = new Response(response.body.pipeThrough(counting), {
      headers: { 'content-type': 'application/wasm' },
    });

    if (typeof WebAssembly.compileStreaming === 'function') {
      return WebAssembly.compileStreaming(counted);
    }

    return WebAssembly.compile(await counted.arrayBuffer());
  }
}
