import { fileURLToPath } from 'node:url';

/** Source and esbuild bundle both place these workers beside this module. */
export function resolveMfskWorkerEntry(kind: 'live' | 'sim' | 'tx', moduleUrl = import.meta.url): string {
  return fileURLToPath(new URL(`./mfsk-${kind}-worker.js`, moduleUrl));
}
