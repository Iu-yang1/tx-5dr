import { describe, expect, it } from 'vitest';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { resolveMfskWorkerEntry } from '../mfsk-worker-path.js';

describe('MFSK worker layout', () => {
  it('resolves both tsc and flat esbuild outputs on the host filesystem', () => {
    for (const relative of ['app/packages/server/dist/decode', 'app/packages/server/dist']) {
      const directory = resolve(tmpdir(), relative);
      const dir = pathToFileURL(directory + sep);
      for (const kind of ['live', 'sim', 'tx'] as const) {
        expect(resolveMfskWorkerEntry(kind, new URL('chunk.js', dir).href))
          .toBe(resolve(directory, `mfsk-${kind}-worker.js`));
        expect(fileURLToPath(new URL(`mfsk-${kind}-worker.js`, dir)))
          .toBe(resolve(directory, `mfsk-${kind}-worker.js`));
      }
    }
  });
});
