import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';

const MODULE_ID = 'virtual:spaf-qpdf-core';
const RESOLVED_ID = `\0${MODULE_ID}`;

export function qpdfCorePlugin(emitNotices = true): Plugin {
  const root = dirname(createRequire(import.meta.url).resolve('@spaf/qpdf-engine/qpdf-core.wasm'));
  function loadCore(): string {
    // The package ships a classic-script factory. Export it statically for our
    // existing module worker, without eval, Blob workers or the browser wrapper.
    const javascript = readFileSync(join(root, 'qpdf-core.js'), 'utf8');
    return `${javascript}\nexport default createQpdfCore;\n`;
  }
  return {
    name: 'spaf-qpdf-core',
    resolveId: id => id === MODULE_ID ? RESOLVED_ID : undefined,
    load: id => id === RESOLVED_ID ? loadCore() : undefined,
    generateBundle() {
      if (!emitNotices) return;
      const files = [
        'LICENSE',
        ...readdirSync(join(root, 'LICENSES')).map(name => `LICENSES/${name}`),
      ];
      for (const name of files) {
        this.emitFile({ type: 'asset', fileName: `pdf-engine/${name}`, source: readFileSync(join(root, name)) });
      }
    },
  };
}
