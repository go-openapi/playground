// @vitest-environment happy-dom
import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import { FakeWorker, fakeCost } from '../../../test/fake-worker.js';
import { WasiSession, type WasiSessionOptions } from './session.svelte.js';

type Request = { text: string; tags: string[] };

function setup(options: Partial<WasiSessionOptions<Request, string>> = {}) {
  const workers: FakeWorker[] = [];
  const state = $state<Request>({ text: 'a', tags: ['x'] });
  const session = new WasiSession<Request, string>({
    spawn: () => {
      const w = new FakeWorker();
      workers.push(w);

      return w as unknown as Worker;
    },
    request: () => state,
    ...options,
  });

  return { session, state, workers, worker: () => workers[workers.length - 1] };
}

describe('WasiSession', () => {
  it('follows a run in its state', () => {
    const t = setup();

    expect(t.session.settled).toBe(false);
    t.session.run();

    expect(t.session.running).toBe(true);
    expect(t.session.progress).toEqual({ phase: 'running' });

    t.worker().send({ kind: 'progress', progress: { phase: 'fetching', received: 1 } });
    expect(t.session.progress).toEqual({ phase: 'fetching', received: 1 });

    t.worker().reply('out');

    expect(t.session.running).toBe(false);
    expect(t.session.progress).toBeNull();
    expect(t.session.settled).toBe(true);
    expect(t.session.result).toBe('out');
    expect(t.session.cost).toEqual(fakeCost);
    expect(t.session.sent).toEqual({ text: 'a', tags: ['x'] });
  });

  it('posts a plain snapshot of the request, which postMessage can clone', () => {
    const t = setup();
    t.session.run();
    const posted = t.worker().posted[0].request;

    expect(() => structuredClone(posted)).not.toThrow();

    t.state.tags.push('y');
    expect(posted).toEqual({ text: 'a', tags: ['x'] });
  });

  it('clears the result on a failed run, unless asked to keep it', () => {
    for (const keepResultOnError of [false, true]) {
      const t = setup({ keepResultOnError });
      t.session.run();
      t.worker().reply('good');
      t.session.run();
      t.worker().send({ kind: 'done', reply: { ok: false, error: 'no envelope' } });

      expect(t.session.error).toBe('no envelope');
      expect(t.session.cost).toBeNull();
      expect(t.session.result).toBe(keepResultOnError ? 'good' : null);
    }
  });

  it('calls onReply after storing the reply', () => {
    let seen: string | null = null;
    const t = setup({
      onReply: () => {
        seen = t.session.result;
      },
    });
    t.session.run();
    t.worker().reply('stored');

    expect(seen).toBe('stored');
  });

  it('does not make the request state a dependency of the effect that runs it', () => {
    const t = setup();
    let effects = 0;

    const stop = $effect.root(() => {
      $effect(() => {
        effects++;
        t.session.run();
      });
    });
    flushSync();
    t.state.text = 'b';
    flushSync();
    stop();

    expect(effects).toBe(1);
    expect(t.workers).toHaveLength(1);
  });

  it('forgets the result on clear, and stops on dispose', () => {
    const t = setup();
    t.session.run();
    t.worker().reply('old');
    t.session.clear();

    expect(t.session.result).toBeNull();
    expect(t.session.settled).toBe(false);
    expect(t.session.sent).toBeNull();

    t.session.run();
    t.session.dispose();

    expect(t.worker().terminated).toBe(true);
    expect(t.session.running).toBe(false);
  });
});
