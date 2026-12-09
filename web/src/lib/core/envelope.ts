// The fields every playground envelope carries, as written by the Go package
// github.com/go-openapi/playground/envelope. An app's envelope type extends BaseEnvelope with its
// own fields.
//
// Both sides test against the files in testdata/envelope at the repository root.

/** The Go runtime's memory figures, read after the run. Under wasm, sys is the high-water mark. */
export type Runtime = {
  sys: number;
  heapAlloc: number;
  totalAlloc: number;
  collections: number;
};

/** One step the guest timed itself, such as "load" or "typecheck". */
export type Timing = {
  name: string;
  ms: number;
};

export type BaseEnvelope = {
  runtime?: Runtime;
  timings?: Timing[];
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function isRuntime(v: unknown): v is Runtime {
  return isRecord(v)
    && typeof v.sys === 'number'
    && typeof v.heapAlloc === 'number'
    && typeof v.totalAlloc === 'number'
    && typeof v.collections === 'number';
}

export function isTiming(v: unknown): v is Timing {
  return isRecord(v) && typeof v.name === 'string' && typeof v.ms === 'number';
}

/**
 * isBaseEnvelope accepts any JSON object whose runtime and timings, when present, have the right
 * shape. Other fields are ignored: an app's guard checks its own fields and calls this one for the
 * shared part.
 */
export function isBaseEnvelope(v: unknown): v is BaseEnvelope {
  if (!isRecord(v)) {
    return false;
  }
  if (v.runtime !== undefined && !isRuntime(v.runtime)) {
    return false;
  }
  if (v.timings !== undefined && !(Array.isArray(v.timings) && v.timings.every(isTiming))) {
    return false;
  }

  return true;
}
