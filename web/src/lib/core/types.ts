// Types shared by the page, the worker and the components.

import type { Timing } from './envelope.js';

/**
 * How serious a diagnostic is. Gutter marks, the drawer filter and the colours key on it. info is for
 * a run's summary; hint is for a choice the program made.
 */
export type Severity = 'error' | 'warning' | 'info' | 'hint';

/** The severities, worst first. The drawer, FileTree's marks and the gutter rank by this order. */
export const severities: readonly Severity[] = ['error', 'warning', 'info', 'hint'];

/** severityRank returns the place of s in severities: 0 for error, the worst. */
export function severityRank(s: Severity): number {
  return severities.indexOf(s);
}

/**
 * What the worker is doing: fetching the .wasm, compiling it, or running the command. The first
 * run of a session spends most of its time fetching; later runs skip the first two phases.
 */
export type Phase = 'fetching' | 'compiling' | 'running';

export type Progress = {
  phase: Phase;
  /** Bytes of the .wasm received so far, while fetching. */
  received?: number;
  /** Bytes expected, when the response gives a length that can be trusted. See expectedBytes. */
  total?: number;
};

/** Labels an app shows for each phase, in place of the defaults: codescan uses { running: 'scanning' }. */
export type PhaseLabels = Partial<Record<Phase, string>>;

/** What a run cost on the host side, measured by the worker. */
export type Cost = {
  /** Fetching and compiling the .wasm. Zero when the worker already held the module. */
  compileMs: number;
  /** Building the instances, summed over every command the request ran. */
  instantiateMs: number;
  /** Running the commands, summed. */
  runMs: number;
  /** The whole request, inside the worker. */
  wallMs: number;
  /** The guest's linear memory after the last command. Wasm memory never shrinks, so this is the peak. */
  memoryBytes: number;
  /** Steps the app's handler timed itself, in order. */
  steps: Timing[];
};

/** The worker's answer to one request. ok: false means the playground failed, not the user's input. */
export type Reply<R> =
  | { ok: true; value: R; cost: Cost }
  | { ok: false; error: string; cost?: Cost };

/** A message from the worker to the page. */
export type WorkerMessage<R> =
  | { kind: 'progress'; progress: Progress }
  | { kind: 'done'; reply: Reply<R> };

/** A file sent to the guest. path is relative to the mount and uses forward slashes. */
export type TreeFile = {
  path: string;
  text: string;
};

/**
 * A file tree for the worker: the whole tree, or what changed since the last send.
 * See TreeSync on the page side and EncodedTree in the worker.
 */
export type TreePayload =
  | { files: TreeFile[] }
  | { patch: TreeFile[]; drop: string[] };
