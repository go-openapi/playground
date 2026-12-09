import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RunLoop } from './run-loop';
import type { Cost, Progress, Reply, WorkerMessage } from './types';

// FakeWorker records what the loop posts, and lets a test answer as the worker would.
class FakeWorker {
  onmessage: ((event: MessageEvent<WorkerMessage<string>>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  posted: { request: unknown; transfer: Transferable[] }[] = [];
  terminated = false;

  postMessage(request: unknown, transfer: Transferable[] = []) {
    this.posted.push({ request, transfer });
  }

  terminate() {
    this.terminated = true;
  }

  send(message: WorkerMessage<string>) {
    this.onmessage?.({ data: message } as MessageEvent<WorkerMessage<string>>);
  }

  reply(value: string) {
    this.send({ kind: 'done', reply: { ok: true, value, cost } });
  }

  fail(message: string) {
    this.onerror?.({ message, preventDefault() {} } as ErrorEvent);
  }
}

const cost: Cost = { compileMs: 0, instantiateMs: 1, runMs: 2, wallMs: 3, memoryBytes: 4, steps: [] };

function setup(options: { debounceMs?: number; transfer?: (q: number) => Transferable[] } = {}) {
  const workers: FakeWorker[] = [];
  const progress: (Progress | null)[] = [];
  const replies: { reply: Reply<string>; sent: number }[] = [];
  let state = 0;

  const loop = new RunLoop<number, string>({
    spawn: () => {
      const w = new FakeWorker();
      workers.push(w);

      return w as unknown as Worker;
    },
    request: () => state,
    onProgress: (p) => progress.push(p),
    onReply: (reply, sent) => replies.push({ reply, sent }),
    ...options,
  });

  return {
    loop,
    workers,
    progress,
    replies,
    set: (v: number) => { state = v; },
    worker: () => workers[workers.length - 1],
  };
}

describe('RunLoop', () => {
  it('sends the request built at send time and delivers the reply with it', () => {
    const t = setup();
    t.set(7);
    t.loop.run();

    expect(t.loop.running).toBe(true);
    expect(t.worker().posted.map((p) => p.request)).toEqual([7]);
    expect(t.progress).toEqual([{ phase: 'running' }]);

    t.worker().reply('ok');

    expect(t.loop.running).toBe(false);
    expect(t.progress).toEqual([{ phase: 'running' }, null]);
    expect(t.replies).toEqual([{ reply: { ok: true, value: 'ok', cost }, sent: 7 }]);
  });

  it('keeps one worker across runs', () => {
    const t = setup();
    t.loop.run();
    t.worker().reply('a');
    t.loop.run();
    t.worker().reply('b');

    expect(t.workers).toHaveLength(1);
    expect(t.worker().posted).toHaveLength(2);
  });

  it('forwards progress reports', () => {
    const t = setup();
    t.loop.run();
    t.worker().send({ kind: 'progress', progress: { phase: 'fetching', received: 10, total: 100 } });

    expect(t.progress.at(-1)).toEqual({ phase: 'fetching', received: 10, total: 100 });
  });

  it('passes the transfer list to postMessage', () => {
    const buffer = new ArrayBuffer(8);
    const t = setup({ transfer: () => [buffer] });
    t.loop.run();

    expect(t.worker().posted[0].transfer).toEqual([buffer]);
  });

  describe('while a run is in flight', () => {
    it('reruns once with the current state when the reply arrives', async () => {
      const t = setup();
      t.set(1);
      t.loop.run();
      t.set(2);
      t.loop.run();
      t.set(3);
      t.loop.run();

      expect(t.worker().posted).toHaveLength(1);

      t.worker().reply('for 1');
      await Promise.resolve();

      expect(t.replies.map((r) => r.sent)).toEqual([1]);
      expect(t.worker().posted.map((p) => p.request)).toEqual([1, 3]);
    });
  });

  describe('schedule', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('runs once after a quiet period', () => {
      const t = setup({ debounceMs: 700 });
      t.loop.schedule();
      vi.advanceTimersByTime(500);
      t.loop.schedule();
      vi.advanceTimersByTime(500);
      t.loop.schedule();

      expect(t.workers).toHaveLength(0);

      vi.advanceTimersByTime(700);

      expect(t.worker().posted).toHaveLength(1);
    });

    it('is dropped by run and by cancel', () => {
      const t = setup();
      t.loop.schedule();
      t.loop.run();
      t.worker().reply('now');
      vi.advanceTimersByTime(1000);

      expect(t.worker().posted).toHaveLength(1);

      t.loop.schedule();
      t.loop.cancel();
      vi.advanceTimersByTime(1000);

      expect(t.worker().posted).toHaveLength(1);
    });
  });

  describe('when the worker fails', () => {
    it('reports a failed reply and starts a new worker on the next run', () => {
      const t = setup();
      t.set(5);
      t.loop.run();
      const first = t.worker();
      first.fail('SyntaxError in worker.js');

      expect(first.terminated).toBe(true);
      expect(t.loop.running).toBe(false);
      expect(t.replies).toEqual([{ reply: { ok: false, error: 'SyntaxError in worker.js' }, sent: 5 }]);

      t.loop.run();

      expect(t.workers).toHaveLength(2);
      expect(t.worker().posted).toHaveLength(1);
    });

    it('uses a default message when the error has none', () => {
      const t = setup();
      t.loop.run();
      t.worker().fail('');

      expect(t.replies[0].reply).toEqual({ ok: false, error: 'the playground worker failed to start' });
    });

    it('sends no reply when no run is in flight', () => {
      const t = setup();
      t.loop.run();
      t.worker().reply('done');
      t.worker().fail('late');

      expect(t.replies).toHaveLength(1);
    });

    it('ignores messages from a worker it replaced', () => {
      const t = setup();
      t.loop.run();
      const old = t.worker();
      old.fail('gone');
      t.loop.run();
      old.reply('stale');

      expect(t.loop.running).toBe(true);
      expect(t.replies).toHaveLength(1);
    });

    it('stays consistent when onReply throws', async () => {
      const workers: FakeWorker[] = [];
      const loop = new RunLoop<number, string>({
        spawn: () => {
          const w = new FakeWorker();
          workers.push(w);

          return w as unknown as Worker;
        },
        request: () => 0,
        onProgress: () => {},
        onReply: () => {
          throw new Error('app bug');
        },
      });
      loop.run();
      loop.run();

      expect(() => workers[0].reply('x')).toThrow('app bug');
      await Promise.resolve();

      expect(workers[0].posted).toHaveLength(2);
    });
  });

  describe('whenIdle', () => {
    it('resolves at once when nothing is running', async () => {
      const t = setup();
      await expect(t.loop.whenIdle()).resolves.toBeUndefined();
    });

    it('waits through a stale rerun', async () => {
      const t = setup();
      let idle = false;
      t.loop.run();
      t.loop.run();
      void t.loop.whenIdle().then(() => { idle = true; });

      t.worker().reply('first');
      await Promise.resolve();
      await Promise.resolve();

      expect(idle).toBe(false);
      expect(t.loop.running).toBe(true);

      t.worker().reply('second');
      await Promise.resolve();

      expect(idle).toBe(true);
    });

    it('waits for a queued rerun when called from onReply', async () => {
      const workers: FakeWorker[] = [];
      let idle = false;
      const loop: RunLoop<number, string> = new RunLoop<number, string>({
        spawn: () => {
          const w = new FakeWorker();
          workers.push(w);

          return w as unknown as Worker;
        },
        request: () => 0,
        onProgress: () => {},
        onReply: (reply) => {
          if (reply.ok && reply.value === 'first') {
            void loop.whenIdle().then(() => { idle = true; });
          }
        },
      });
      loop.run();
      loop.run();
      workers[0].reply('first');
      await Promise.resolve();
      await Promise.resolve();

      expect(idle).toBe(false);

      workers[0].reply('second');
      await Promise.resolve();

      expect(idle).toBe(true);
    });

    it('waits for a pending schedule', async () => {
      vi.useFakeTimers();
      try {
        const t = setup({ debounceMs: 100 });
        let idle = false;
        t.loop.schedule();
        void t.loop.whenIdle().then(() => { idle = true; });
        await Promise.resolve();

        expect(idle).toBe(false);

        vi.advanceTimersByTime(100);
        t.worker().reply('done');
        await Promise.resolve();

        expect(idle).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('dispose', () => {
    it('terminates the worker, ignores later runs and releases waiters', async () => {
      const t = setup();
      t.loop.run();
      const waiting = t.loop.whenIdle();
      t.loop.dispose();

      expect(t.worker().terminated).toBe(true);
      expect(t.loop.running).toBe(false);
      await expect(waiting).resolves.toBeUndefined();

      t.loop.run();
      t.loop.schedule();

      expect(t.workers).toHaveLength(1);
    });
  });
});
