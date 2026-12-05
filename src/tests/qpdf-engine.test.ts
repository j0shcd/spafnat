// @vitest-environment node
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createContext, runInContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const root = dirname(createRequire(import.meta.url).resolve('@spaf/qpdf-engine/qpdf-core.wasm'));
const javascript = readFileSync(join(root, 'qpdf-core.js'));
const wasm = readFileSync(join(root, 'qpdf-core.wasm'));

describe('PDF engine', () => {
  it('runs the distributed engine and verifies its upstream version', async () => {
    const stdout: string[] = [];
    const context = createContext({
      window: {}, WebAssembly, Uint8Array, Int8Array, Uint16Array, Int16Array,
      Uint32Array, Int32Array, Float32Array, Float64Array, BigInt64Array,
      BigUint64Array, ArrayBuffer, TextDecoder, TextEncoder, URL, performance,
      crypto: globalThis.crypto, setTimeout, clearTimeout,
      console: { log: () => {}, error: () => {} },
    });
    runInContext(javascript.toString('utf8'), context, { timeout: 1000 });
    const core = await context.createQpdfCore({
      wasmBinary: new Uint8Array(wasm), noInitialRun: true, noExitRuntime: true,
      print: (line: string) => stdout.push(line), printErr: () => {},
    });
    expect(core.callMain(['--version'])).toBe(0);
    expect(stdout.join('\n')).toMatch(/version 12\.4\.2(?:\n|$)/);
  });
});
