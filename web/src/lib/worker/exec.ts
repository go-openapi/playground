import { ConsoleStdout, File, OpenFile, WASI, type Fd, type PreopenDirectory } from '@bjorn3/browser_wasi_shim';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** One command to run in the guest. */
export type Command = {
  /** URL of the .wasm, absolute or relative to the worker script. */
  wasm: string;
  /** argv. args[0] is the program name, as the command sees it. */
  args: string[];
  /** Environment, as KEY=value strings. */
  env?: string[];
  /** Bytes or text on stdin. Empty by default. */
  stdin?: string | Uint8Array;
  /** Directories to mount, as fds 3, 4, … in this order. See dir and EncodedTree. */
  preopens?: PreopenDirectory[];
};

export type CommandResult = {
  /** The code the command passed to proc_exit; 0 when it returned from _start. -1 after a trap. */
  exitCode: number;
  stdout: string;
  stderr: string;
  /**
   * The message of a WebAssembly trap that ended the run, such as "unreachable" when the Go runtime
   * aborts on running out of memory. Undefined when the command exited.
   */
  trap?: string;
  /** Parses stdout as JSON and checks it with guard. Null on empty output, invalid JSON or a failed guard. */
  json<T>(guard: (v: unknown) => v is T): T | null;
};

/** What runCommand measured, besides the result. */
export type CommandCost = {
  instantiateMs: number;
  runMs: number;
  memoryBytes: number;
};

/**
 * runCommand instantiates module and runs it as a WASI command.
 *
 * stdout and stderr are collected as raw bytes and decoded at the end, so a last line without a
 * newline is kept. A WebAssembly trap is caught and returned in trap; any other exception from the
 * guest is rethrown.
 */
export async function runCommand(
  module: WebAssembly.Module,
  command: Command,
): Promise<{ result: CommandResult; cost: CommandCost }> {
  const out: Uint8Array[] = [];
  const err: Uint8Array[] = [];
  const stdin = typeof command.stdin === 'string' ? encoder.encode(command.stdin) : command.stdin ?? new Uint8Array();
  const fds: Fd[] = [
    new OpenFile(new File(stdin)),
    new ConsoleStdout((chunk) => out.push(chunk)),
    new ConsoleStdout((chunk) => err.push(chunk)),
    ...(command.preopens ?? []),
  ];

  // The shim turns its debug log on when debug is undefined: one console line per WASI call.
  const wasi = new WASI(command.args, command.env ?? [], fds, { debug: false });

  const instantiating = performance.now();
  const instance = await WebAssembly.instantiate(module, {
    wasi_snapshot_preview1: wasi.wasiImport as unknown as WebAssembly.ModuleImports,
  });
  const instantiateMs = performance.now() - instantiating;

  const running = performance.now();
  let exitCode: number;
  let trap: string | undefined;
  try {
    exitCode = wasi.start(instance as unknown as { exports: { memory: WebAssembly.Memory; _start: () => unknown } });
  } catch (e) {
    if (!(e instanceof WebAssembly.RuntimeError)) {
      throw e;
    }
    exitCode = -1;
    trap = e.message;
  }
  const runMs = performance.now() - running;

  // Read now: the instance is dropped when this function returns. Wasm memory never shrinks, so
  // this is the peak of the run.
  const memoryBytes = (instance.exports.memory as WebAssembly.Memory | undefined)?.buffer.byteLength ?? 0;

  const stdout = decode(out);
  const result: CommandResult = {
    exitCode,
    stdout,
    stderr: decode(err),
    trap,
    json<T>(guard: (v: unknown) => v is T): T | null {
      if (!stdout.trim()) {
        return null;
      }
      try {
        const value: unknown = JSON.parse(stdout);

        return guard(value) ? value : null;
      } catch {
        return null;
      }
    },
  };

  return { result, cost: { instantiateMs, runMs, memoryBytes } };
}

function decode(chunks: Uint8Array[]): string {
  const total = chunks.reduce((n, c) => n + c.byteLength, 0);
  const all = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }

  return decoder.decode(all);
}
