import type { Cost, WorkerMessage } from '../src/lib/core/types.js';

export const fakeCost: Cost = { compileMs: 0, instantiateMs: 1, runMs: 2, wallMs: 3, memoryBytes: 4, steps: [] };

// FakeWorker records what the loop posts, and lets a test answer as the worker would.
export class FakeWorker {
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
    this.send({ kind: 'done', reply: { ok: true, value, cost: fakeCost } });
  }

  fail(message: string) {
    this.onerror?.({ message, preventDefault() {} } as ErrorEvent);
  }
}
