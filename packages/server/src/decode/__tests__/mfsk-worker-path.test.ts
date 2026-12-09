import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { resolveMfskWorkerEntry } from '../mfsk-worker-path.js';

describe('MFSK worker layout', () => {
  it('resolves both tsc and flat esbuild outputs', () => {
    for (const dir of ['file:///app/packages/server/dist/decode/', 'file:///app/packages/server/dist/']) {
      for (const kind of ['live','sim','tx'] as const) {
        expect(resolveMfskWorkerEntry(kind, dir + 'chunk.js')).toBe(fileURLToPath(dir + `mfsk-${kind}-worker.js`));
      }
    }
  });
});
