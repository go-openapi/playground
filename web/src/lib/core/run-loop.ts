import type { Progress, Reply, WorkerMessage } from './types.js';

export type RunLoopOptions<Q, R> = {
  /**
   * Creates the worker. Write the constructor in the app's own module, so Vite sees and bundles the
   * worker script:
   *
   *     spawn: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
   */
  spawn: () => Worker;
  /** Builds the request at send time, so a rerun sends the current state. Must return a cloneable value. */
  request: () => Q;
  /** Delay of schedule(), in milliseconds. Default 700. */
  debounceMs?: number;
  /** Buffers to transfer instead of copy. */
  transfer?: (request: Q) => Transferable[];
  /** Receives each progress report, then null when the run ends. */
  onProgress: (progress: Progress | null) => void;
  /** Receives each reply, with the request it answers. */
  onReply: (reply: Reply<R>, sent: Q) => void;
};

const defaultDebounceMs = 700;

/**
 * RunLoop sends requests to a worker one at a time.
 *
 * run() sends a request now. If a run is already in flight, it marks the result stale instead,
 * and the loop sends a fresh request as soon as the current reply arrives. schedule() runs after
 * debounceMs of quiet: call it on every keystroke, and a burst of typing costs one run.
 *
 * The worker starts on the first run and stays alive between runs, so it can keep the compiled
 * module. If it fails to load or throws outside its handler, the loop reports a failed reply and
 * starts a new worker on the next run.
 */
export class RunLoop<Q, R> {
  readonly #options: RunLoopOptions<Q, R>;
  #worker: Worker | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #running = false;
  #stale = false;
  #rerunQueued = false;
  #sent: Q | null = null;
  #disposed = false;
  #waiters: (() => void)[] = [];

  constructor(options: RunLoopOptions<Q, R>) {
    this.#options = options;
  }

  /** True from send until the reply arrives. */
  get running(): boolean {
    return this.#running;
  }

  run(): void {
    if (this.#disposed) {
      return;
    }
    this.#clearTimer();
    if (this.#running) {
      this.#stale = true;

      return;
    }

    const request = this.#options.request();
    const worker = this.#ensureWorker();
    this.#running = true;
    this.#sent = request;
    this.#options.onProgress({ phase: 'running' });
    worker.postMessage(request, this.#options.transfer?.(request) ?? []);
  }

  schedule(): void {
    if (this.#disposed) {
      return;
    }
    this.#clearTimer();
    this.#timer = setTimeout(() => {
      this.#timer = null;
      this.run();
    }, this.#options.debounceMs ?? defaultDebounceMs);
  }

  /** Drops a pending schedule(). A run in flight goes on. */
  cancel(): void {
    this.#clearTimer();
    this.#settle();
  }

  /** Resolves once no run is in flight, none is queued and no schedule() is pending. */
  whenIdle(): Promise<void> {
    return new Promise((resolve) => {
      this.#waiters.push(resolve);
      this.#settle();
    });
  }

  /** Stops the worker. Later calls to run and schedule do nothing; whenIdle resolves at once. */
  dispose(): void {
    this.#disposed = true;
    this.#clearTimer();
    this.#worker?.terminate();
    this.#worker = null;
    this.#running = false;
    this.#stale = false;
    this.#settle();
  }

  #ensureWorker(): Worker {
    if (this.#worker) {
      return this.#worker;
    }

    const worker = this.#options.spawn();
    worker.onmessage = (event: MessageEvent<WorkerMessage<R>>) => {
      if (worker !== this.#worker) {
        return;
      }
      const message = event.data;
      if (message.kind === 'progress') {
        this.#options.onProgress(message.progress);

        return;
      }
      this.#finish(message.reply);
    };
    worker.onerror = (event: ErrorEvent) => {
      event.preventDefault();
      this.#crash(event.message || 'the playground worker failed to start');
    };
    worker.onmessageerror = () => {
      this.#crash('the playground worker sent a message that could not be read');
    };
    this.#worker = worker;

    return worker;
  }

  #crash(error: string) {
    this.#worker?.terminate();
    this.#worker = null;
    if (this.#running) {
      this.#finish({ ok: false, error });
    }
  }

  #finish(reply: Reply<R>) {
    const sent = this.#sent as Q;
    this.#running = false;
    this.#sent = null;
    const rerun = this.#stale;
    this.#stale = false;
    // Set before the callbacks, so a whenIdle() called from onReply waits for the rerun.
    this.#rerunQueued = rerun;

    try {
      this.#options.onProgress(null);
      this.#options.onReply(reply, sent);
    } finally {
      if (rerun) {
        queueMicrotask(() => {
          this.#rerunQueued = false;
          try {
            this.run();
          } finally {
            this.#settle();
          }
        });
      } else {
        this.#settle();
      }
    }
  }

  #clearTimer() {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
  }

  #settle() {
    if (this.#running || this.#stale || this.#rerunQueued || this.#timer !== null) {
      return;
    }
    const waiters = this.#waiters;
    this.#waiters = [];
    for (const resolve of waiters) {
      resolve();
    }
  }
}
