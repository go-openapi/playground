import type { Cost, Progress, Reply, WorkerMessage } from '../core/types.js';
import { runCommand, type Command, type CommandResult } from './exec.js';
import { ModuleCache, type Fetch } from './modules.js';

/** What a handler gets besides its request. */
export interface RunContext {
  /** Loads the module (once per URL per worker), runs the command, and adds its cost to the reply's. */
  exec(command: Command): Promise<CommandResult>;
  /** Sends a progress report. exec already reports fetching, compiling and running. */
  report(progress: Progress): void;
  /** Runs work and records its duration in Cost.steps under step. */
  time<T>(step: string, work: () => T | Promise<T>): Promise<T>;
}

export type Handler<Q, R> = (request: Q, ctx: RunContext) => Promise<R>;

/**
 * RunError is a failure to report as such: its message reaches the page as Reply.error. Throw it
 * from a handler when the command did not produce a usable result. Any other exception thrown by a
 * handler is reported the same way.
 */
export class RunError extends Error {
  override name = 'RunError';
}

/**
 * failure returns the RunError for a command that wrote no usable result: its stderr when it wrote
 * one, the trap when it crashed, or a line naming its exit code.
 *
 *     const env = r.json(isEchoEnvelope);
 *     if (!env) throw failure('echoplay', r);
 */
export function failure(program: string, r: CommandResult): RunError {
  const stderr = r.stderr.trim();
  if (stderr) {
    return new RunError(stderr);
  }
  if (r.trap) {
    return new RunError(`${program} crashed: ${r.trap}`);
  }

  return new RunError(`${program} exited with code ${r.exitCode} and wrote no result`);
}

// resolve makes a relative .wasm URL absolute against the worker script's location. Outside a
// worker (in tests) there is no location, and the URL must already be absolute.
function resolve(url: string): string {
  const base = (globalThis as { location?: { href: string } }).location?.href;

  return base ? new URL(url, base).href : url;
}

/**
 * handle runs one request through handler and returns its reply, measuring the cost. serve calls it
 * for each message; tests call it directly.
 */
export async function handle<Q, R>(
  handler: Handler<Q, R>,
  request: Q,
  modules: ModuleCache,
  report: (p: Progress) => void,
): Promise<Reply<R>> {
  const started = performance.now();
  const cost: Cost = { compileMs: 0, instantiateMs: 0, runMs: 0, wallMs: 0, memoryBytes: 0, steps: [] };

  const ctx: RunContext = {
    async exec(command) {
      const { module, compileMs } = await modules.load(resolve(command.wasm), report);
      cost.compileMs += compileMs;
      report({ phase: 'running' });
      const { result, cost: spent } = await runCommand(module, command);
      cost.instantiateMs += spent.instantiateMs;
      cost.runMs += spent.runMs;
      cost.memoryBytes = spent.memoryBytes;

      return result;
    },
    report,
    async time(step, work) {
      const t = performance.now();
      try {
        return await work();
      } finally {
        cost.steps.push({ name: step, ms: performance.now() - t });
      }
    },
  };

  try {
    const value = await handler(request, ctx);
    cost.wallMs = performance.now() - started;

    return { ok: true, value, cost };
  } catch (err) {
    cost.wallMs = performance.now() - started;

    return { ok: false, error: err instanceof Error ? err.message : String(err), cost };
  }
}

/** The part of a worker's global scope serve uses. */
export type WorkerScope = {
  onmessage: ((event: MessageEvent) => void) | null;
  postMessage(message: unknown): void;
};

/**
 * serve answers the page's requests with handler. Call it once, at the top of the worker module:
 *
 *     serve<EchoRequest, EchoEnvelope>(async (request, ctx) => {
 *       const files = request.files.map((f) => [f.path, f.text] as [string, string]);
 *       const r = await ctx.exec({ wasm: request.wasm, args: ['echoplay'], preopens: [dir('/src', files)] });
 *       const envelope = r.json(isEchoEnvelope);
 *       if (!envelope) {
 *         throw failure('echoplay', r);
 *       }
 *
 *       return envelope;
 *     });
 *
 * The worker keeps compiled modules between requests. Requests arrive one at a time: RunLoop sends
 * the next only after the reply.
 */
export function serve<Q, R>(handler: Handler<Q, R>, options: { scope?: WorkerScope; fetch?: Fetch } = {}): void {
  const scope = options.scope ?? (self as unknown as WorkerScope);
  const modules = new ModuleCache(options.fetch);
  const post = (message: WorkerMessage<R>) => scope.postMessage(message);

  scope.onmessage = (event: MessageEvent<Q>) => {
    void handle(handler, event.data, modules, (progress) => post({ kind: 'progress', progress }))
      .then((reply) => post({ kind: 'done', reply }));
  };
}
