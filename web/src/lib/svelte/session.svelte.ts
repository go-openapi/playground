import { untrack } from 'svelte';
import { RunLoop } from '../core/run-loop.js';
import type { Cost, Progress, Reply } from '../core/types.js';

export type WasiSessionOptions<Q, R> = {
  /** Creates the worker. Write the constructor in the app's module: see RunLoopOptions.spawn. */
  spawn: () => Worker;
  /**
   * Builds the request from the app's state. WasiSession calls it untracked and snapshots the
   * result, so it may read $state freely, even when run() is called from an effect.
   */
  request: () => Q;
  /** Delay of schedule(), in milliseconds. Default 700. */
  debounceMs?: number;
  /** Keep the last result when a run fails. Default false: a failed run clears it. */
  keepResultOnError?: boolean;
  /** Called after the session has stored each reply. Use it for state of the app's own, such as TreeSync.forget(). */
  onReply?: (reply: Reply<R>, sent: Q) => void;
};

/**
 * WasiSession is a RunLoop with its state in Svelte runes, for components to read.
 *
 * Hold one in the app's store and build the request from the store's state:
 *
 *     session = new WasiSession<EchoRequest, EchoEnvelope>({
 *       spawn: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
 *       request: () => ({ wasm: this.wasmUrl, files: this.files, flags: this.flags }),
 *     });
 *
 * result, cost and sent use $state.raw: each reply replaces them whole, so they are not made
 * deeply reactive.
 */
export class WasiSession<Q, R> {
  /** True from send until the reply arrives. */
  running = $state(false);
  /** The worker's last report while running; null between runs. */
  progress = $state<Progress | null>(null);
  /** The value of the last successful run. */
  result = $state.raw<R | null>(null);
  /** The cost of the last run, successful or not, when the worker measured one. */
  cost = $state.raw<Cost | null>(null);
  /** The error of the last run when it failed (the playground failed, not the user's input); '' otherwise. */
  error = $state('');
  /** True once a run has finished, ok or not. Tells "nothing yet" from "an empty result". */
  settled = $state(false);
  /** The request the last reply answers. */
  sent = $state.raw<Q | null>(null);

  readonly #loop: RunLoop<Q, R>;
  readonly #options: WasiSessionOptions<Q, R>;

  constructor(options: WasiSessionOptions<Q, R>) {
    this.#options = options;
    this.#loop = new RunLoop<Q, R>({
      spawn: options.spawn,
      debounceMs: options.debounceMs,
      request: () => untrack(() => $state.snapshot(options.request()) as Q),
      onProgress: (p) => {
        this.progress = p;
        this.running = p !== null;
      },
      onReply: (reply, sent) => this.#accept(reply, sent),
    });
  }

  /** Runs now, or once more after the run in flight. */
  run(): void {
    this.#loop.run();
  }

  /** Runs after the debounce delay. Call it on every edit. */
  schedule(): void {
    this.#loop.schedule();
  }

  /** Drops a pending schedule(). */
  cancel(): void {
    this.#loop.cancel();
  }

  /** Resolves once no run is in flight, queued or scheduled. */
  whenIdle(): Promise<void> {
    return this.#loop.whenIdle();
  }

  /** Forgets the last result, for when the input it describes is gone (a new example, a new tree). */
  clear(): void {
    this.result = null;
    this.cost = null;
    this.error = '';
    this.settled = false;
    this.sent = null;
  }

  /** Stops the worker. */
  dispose(): void {
    this.#loop.dispose();
    this.running = false;
    this.progress = null;
  }

  #accept(reply: Reply<R>, sent: Q) {
    this.settled = true;
    this.sent = sent;
    this.cost = reply.cost ?? null;
    if (reply.ok) {
      this.result = reply.value;
      this.error = '';
    } else {
      this.error = reply.error;
      if (!this.#options.keepResultOnError) {
        this.result = null;
      }
    }
    this.#options.onReply?.(reply, sent);
  }
}
