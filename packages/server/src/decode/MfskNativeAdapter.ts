import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { isAbsolute, dirname, basename } from 'node:path';
import type { DigitalCodecMode } from '@tx5dr/contracts';

/**
 * Experimental native codec loader. It does not silently fall back to
 * wsjtx-lib or declare any mode available to the physical radio runtime.
 * Call it inside a codec worker, never synchronously on an audio/UI thread.
 */
export function resolveMfskNativeModulePath(moduleUrl: string, packagedPath?: string): string {
  if (packagedPath) {
    if (!isAbsolute(packagedPath)) throw new Error('TX5DR_MFSK_NATIVE_PATH must be absolute');
    return packagedPath;
  }
  // Bundled server chunks and workers live directly in server/dist; the
  // source and unbundled runtime are one level deeper in decode/.
  const directory = dirname(fileURLToPath(moduleUrl));
  const relative = basename(directory) === 'dist'
    ? '../../mfsk-native/mfsk-native.node'
    : '../../../mfsk-native/mfsk-native.node';
  return fileURLToPath(new URL(relative, moduleUrl));
}

export const MFSK_NATIVE_MODULE_PATH = resolveMfskNativeModulePath(
  import.meta.url, process.env.TX5DR_MFSK_NATIVE_PATH,
);

export const MFSK_EXPECTED_CODEC_VERSION = 'mfsk-core/0.17.0; tx5dr-fork/8ce588da3c77; tx5dr-napi/0.1.0';

export interface MfskNativeRow {
  text: string;
  frequencyHz: number;
  snrDb: number;
  dtSeconds: number;
  /** Complete calls from accepted 77-bit fields; never parsed from display text. */
  learnedCallsigns?: string[];
}

export interface MfskNativeWaveform {
  canonicalText: string;
  sampleRate: number;
  sampleCount: number;
  pcmF32Le: Buffer;
}

export interface MfskNativeModule {
  codecVersion(): string;
  supportedModes(): string[];
  encodeSlotted(mode: string, text: string, audioHz: number): MfskNativeWaveform;
  decodeSlotted(mode: string, pcmF32Le: Buffer): MfskNativeRow[];
  encodeJtty(text: string, audioHz: number): MfskNativeWaveform;
  encodeMsk144Standard(call1: string, call2: string, report: string, periodSeconds: number): MfskNativeWaveform;
  SlottedSession: new (mode: string) => {
    decode(pcmF32Le: Buffer, periodIndex?: number, earlyPrefix?: boolean): MfskNativeRow[];
    preloadCallsigns(calls: string[]): void;
    setParameters(depth: number, averaging: boolean, rxHz?: number, toleranceHz?: number): void;
    setParallelThreads(threads: number): void;
    setQ65SearchOptions(seconds?: number, score?: number, maxCandidates?: number): void;
    setQ65ChannelOptions(driftBins?: number, fadingModel?: string, b90Ts?: number): void;
    setWsprOptions(cycles?: number, candidates?: number, osdDepth?: number, passes?: number): void;
    setFrameOptions(apMode: string, strategy: string, syncMin?: number, maxCandidates?: number): void;
    frameDiagnostics(): { mode: 'FT8'|'FT4'; depth: 1|2|3; threads: number; apMode: 'off'|'cq-only'|'full'; strategy: string; syncMin: number; maxCandidates: number; osd: boolean };
    setApContext(myCall: string, myGrid: string, dxCall: string, dxGrid: string, progress: number, enabled: boolean): void;
    setEmeDelay(enabled: boolean): void;
    clear(): void;
  };
  JttySession: new (audioHz: number, toleranceHz?: number, rawFirst?: boolean, sequential?: boolean, carry?: boolean) => {
    push(pcmF32Le: Buffer): Array<{
      id: string; text: string; state: string; frequencyHz: number;
      startSeconds: number; endSeconds: number; snrDb: number;
    }>;
    finish(): Array<{
      id: string; text: string; state: string; frequencyHz: number;
      startSeconds: number; endSeconds: number; snrDb: number;
    }>;
    reset(): void;
  };
  Msk144Session: new (audioHz: number, toleranceHz: number, depth?: number) => {
    push(pcmF32Le: Buffer): MfskNativeRow[];
    configureShorthand(enabled: boolean, call1: string, call2: string): void;
    configureEqualizer(enabled: boolean, dxCall: string): void;
    equalizerStatus(): {
      enabled: boolean; trained: boolean; trainingFrames: number;
      residualRmsRad: number; coefficients: number[];
    };
    newPeriod(): void;
    reset(): void;
  };
}

export type MfskNativeLoadResult =
  | { ready: true; module: MfskNativeModule; version: string; nativeModes: readonly string[] }
  | { ready: false; reason: string };

const requireNative = createRequire(import.meta.url);

function hasFunction(value: unknown, name: string): boolean {
  return value !== null && typeof value === 'object'
    && typeof (value as Record<string, unknown>)[name] === 'function';
}

export function validateNativeModule(module: unknown): MfskNativeLoadResult {
  for (const method of [
    'codecVersion', 'supportedModes', 'encodeSlotted', 'decodeSlotted',
    'encodeJtty', 'encodeMsk144Standard',
    'SlottedSession', 'JttySession', 'Msk144Session',
  ]) {
    if (!hasFunction(module, method)) {
      return { ready: false, reason: `missing native symbol ${method}` };
    }
  }
  const native = module as MfskNativeModule;
  try {
    const nativeModes = native.supportedModes();
    const required = ['FT8', 'FT4', 'WSPR', 'Q65-60B', 'MSK144', 'JTTY'];
    if (!Array.isArray(nativeModes) || !required.every(mode => nativeModes.includes(mode))) {
      return { ready: false, reason: 'missing required protocol families in native build' };
    }
    const version = native.codecVersion();
    if (version !== MFSK_EXPECTED_CODEC_VERSION) {
      return { ready: false, reason: `unexpected native codec version ${version}` };
    }
    return { ready: true, module: native, version, nativeModes: [...nativeModes] };
  } catch (error) {
    return { ready: false, reason: `native capability probe failed: ${error instanceof Error ? error.message : String(error)}` };
  }
}

export function loadMfskNative(path = MFSK_NATIVE_MODULE_PATH): MfskNativeLoadResult {
  try {
    return validateNativeModule(requireNative(path) as unknown);
  } catch (error) {
    return { ready: false, reason: `native module unavailable: ${error instanceof Error ? error.message : String(error)}` };
  }
}

export function verifyNativeWaveform(
  result: MfskNativeWaveform,
  requestedText: string,
  mode: DigitalCodecMode,
): Float32Array {
  if (mode === 'MSK144' || mode === 'JTTY') {
    throw new Error('streaming waveform must use its mode-specific TX validator');
  }
  // Never silently transmit a canonicalized message that differs from the intent.
  const normalize = (s: string) => s.trim().toUpperCase().replace(/\s+/g, ' ');
  if (normalize(result.canonicalText) !== normalize(requestedText)) {
    throw new Error(`native TX text mismatch: expected ${requestedText}, got ${result.canonicalText}`);
  }
  if (result.sampleRate !== 12_000 || !Number.isSafeInteger(result.sampleCount)
    || result.sampleCount <= 0 || result.sampleCount > 12_000 * 310
    || !Buffer.isBuffer(result.pcmF32Le)
    || result.pcmF32Le.byteLength !== result.sampleCount * 4) {
    throw new Error('invalid native PCM size/sample rate');
  }
  const pcm = new Float32Array(result.sampleCount);
  for (let i = 0; i < pcm.length; i++) {
    const sample = result.pcmF32Le.readFloatLE(i * 4);
    if (!Number.isFinite(sample) || Math.abs(sample) > 1.000001) {
      throw new Error(`native PCM contains invalid sample at ${i}`);
    }
    pcm[i] = sample;
  }
  return pcm;
}
