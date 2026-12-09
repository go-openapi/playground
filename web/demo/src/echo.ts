// The demo's request and envelope, shared by the page and the worker.

import { isBaseEnvelope, type BaseEnvelope, type TreeFile } from '@go-openapi/playground/core';

export type EchoRequest = {
  wasm: string;
  files: TreeFile[];
  flags: string[];
};

/** What echoplay writes: see demo/cmd/echoplay. */
export type EchoEnvelope = BaseEnvelope & {
  args: string[];
  files: { path: string; bytes: number; lines: number }[];
};

export function isEchoEnvelope(v: unknown): v is EchoEnvelope {
  const e = v as EchoEnvelope;

  return isBaseEnvelope(v) && Array.isArray(e.args) && Array.isArray(e.files);
}
