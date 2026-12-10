import { dir, failure, serve } from '@go-openapi/playground/worker';
import { isEchoEnvelope, type EchoEnvelope, type EchoRequest } from './echo.js';

serve<EchoRequest, EchoEnvelope>(async (request, ctx) => {
  const src = await ctx.time('mount', () => dir('/src', request.files.map((f) => [f.path, f.text] as [string, string])));
  const r = await ctx.exec({ wasm: request.wasm, args: ['echoplay', ...request.flags], preopens: [src] });
  const envelope = r.json(isEchoEnvelope);
  if (!envelope) {
    throw failure('echoplay', r);
  }

  return envelope;
});
