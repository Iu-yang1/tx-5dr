import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { validateNativeModule, MFSK_NATIVE_MODULE_PATH } from '../decode/MfskNativeAdapter.js';

const loadNative = createRequire(import.meta.url);

/**
 * Native module diagnostic script — runs as an isolated child process.
 *
 * Sequentially attempts to import each native module used by the server.
 * The desktop supervisor reads stdout line-by-line to determine
 * which modules loaded and which failed or crashed the process.
 *
 * Protocol (one line per event, flushed immediately):
 *   CHECKING:<module>   — about to load <module>
 *   OK:<module>         — import succeeded
 *   FAIL:<module>:<msg> — import threw a JS error (process still alive)
 *   DONE               — all checks finished
 *
 * If the process dies between CHECKING:X and the corresponding OK/FAIL,
 * module X caused a fatal crash (e.g. native binding segfault).
 */

export const NATIVE_MODULES = [
  'audify',
  'serialport',
  'bcrypt',
  'node-datachannel',
  'rubato-fft-node',
  'rasterwave-node',
  'hamlib',
  'icom-wlan-node',
  'node-wav',
  'onnxruntime-node',
  'mfsk-native',
  '@boybook/ft8rs-node',
];

export const DEGRADABLE_NATIVE_MODULES = new Set([
  '@boybook/ft8rs-node',
  'node-datachannel',
  'rasterwave-node',
]);

export type NativeModuleImporter = (moduleName: string) => Promise<unknown>;
export type NativeModuleLineWriter = (line: string) => void;

function defaultWriteLine(line: string): void {
  process.stdout.write(line + '\n');
}

export async function runNativeModulePreflight({
  importer = (moduleName: string) => moduleName==='mfsk-native'
    ? Promise.resolve().then(() => {
      const result = validateNativeModule(loadNative(MFSK_NATIVE_MODULE_PATH));
      if (!result.ready) throw new Error(result.reason);
      return result.module;
    }) : import(moduleName),
  writeLine = defaultWriteLine,
  platform = process.platform,
  arch = process.arch,
}: {
  importer?: NativeModuleImporter;
  writeLine?: NativeModuleLineWriter;
  platform?: NodeJS.Platform;
  arch?: string;
} = {}): Promise<boolean> {
  let blockingFailure = false;

  for (const mod of NATIVE_MODULES) {
    writeLine(`CHECKING:${mod}`);
    try {
      await importer(mod);
      writeLine(`OK:${mod}`);
    } catch (err: unknown) {
      const optionalOnnx = mod === 'onnxruntime-node' && platform === 'darwin' && arch === 'x64';
      if (!DEGRADABLE_NATIVE_MODULES.has(mod) && !optionalOnnx) {
        blockingFailure = true;
      }
      const msg = err instanceof Error ? err.message : String(err);
      // Keep message on a single line so the parent parser stays simple
      writeLine(`FAIL:${mod}:${msg.replace(/\n/g, ' ')}`);
    }
  }
  writeLine('DONE');
  return !blockingFailure;
}

export async function main(): Promise<number> {
  const allOk = await runNativeModulePreflight();
  return allOk ? 0 : 1;
}

export function isDirectEntryRun(entry: string | undefined = process.argv[1], moduleUrl = import.meta.url): boolean {
  if (!entry) return false;
  try {
    return fs.realpathSync(fileURLToPath(moduleUrl)) === fs.realpathSync(path.resolve(entry));
  } catch {
    return false;
  }
}

if (isDirectEntryRun()) {
  main().then((exitCode) => {
    process.exitCode = exitCode;
  }).catch((err) => {
    defaultWriteLine(`ERROR:${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
