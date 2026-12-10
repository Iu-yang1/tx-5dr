import type { DecodeRequest, DecodeResult } from '@tx5dr/core';
import { FrameDecoderDiagnosticsSchema, type FrameDecoderDiagnostics } from '@tx5dr/contracts';
import { resampleAudioProfessional } from '../utils/audioUtils.js';
import { loadMfskNative, type MfskNativeModule, type MfskNativeRow } from './MfskNativeAdapter.js';
import type { CallsignHashSnapshot } from './CallsignHashRegistry.js';

export interface MfskNativeSlotHandle {
  decode(pcmF32Le: Buffer, periodIndex?: number, earlyPrefix?: boolean): MfskNativeRow[];
  preloadCallsigns(calls: string[]): void;
  setParameters(depth: number, averaging: boolean, rxHz?: number, toleranceHz?: number): void;
  setParallelThreads?: (threads: number) => void;
  setFrameOptions?: (apMode: string, strategy: string, syncMin?: number, maxCandidates?: number) => void;
  frameDiagnostics?: () => Omit<FrameDecoderDiagnostics, 'timestampMs'>;
  setApContext(myCall: string, myGrid: string, dxCall: string, dxGrid: string, progress: number, enabled: boolean): void;
  clear(): void;
}

interface SlotSession {
  id: string;
  mode: 'FT8' | 'FT4';
  depth: number;
  tuningFingerprint: string;
  handle: MfskNativeSlotHandle;
  hashVersion: number;
  seen: Set<string>;
}

/**
 * Experimental, opt-in FT8/FT4 decode backend running INSIDE the existing
 * isolated process pool. It never falls back silently to a different codec.
 *
 * DecodeRequest / DecodeResult are unchanged to avoid bypassing the host's
 * existing session cancellation and TX-decision deadline logic.
 */
export class MfskDecodeWorkerCore {
  private readonly native: MfskNativeModule;
  private session: SlotSession | null = null;
  private decoding = false;
  private learnedCalls: string[] = [];
  private lastDiagnostics?: FrameDecoderDiagnostics;

  getFrameDiagnostics(): FrameDecoderDiagnostics | undefined { return this.lastDiagnostics; }

  constructor(nativeModule?: MfskNativeModule) {
    if (nativeModule) {
      this.native = nativeModule;
    } else {
      const load = loadMfskNative();
      if (!load.ready) throw new Error(load.reason);
      this.native = load.module;
    }
  }

  takeLearnedCalls(): string[] {
    const calls = this.learnedCalls;
    this.learnedCalls = [];
    return calls;
  }

  async decode(request: DecodeRequest, hashSnapshot?: CallsignHashSnapshot): Promise<DecodeResult> {
    this.learnedCalls = [];
    if (this.decoding) throw new Error('Concurrent native decode is prohibited');
    this.decoding = true;
    try {
      return await this.decodeInternal(request, hashSnapshot);
    } finally {
      this.decoding = false;
    }
  }

  endSession(id: string): void {
    if (this.decoding) throw new Error('Cannot end session during native decode');
    if (this.session?.id === id) this.session = null;
  }

  private async decodeInternal(request: DecodeRequest, hashSnapshot?: CallsignHashSnapshot): Promise<DecodeResult> {
    const started = performance.now();
    const mode = request.mode;
    if (mode !== 'FT8' && mode !== 'FT4') {
      throw new Error(`Unsupported legacy IPC mode: ${String(mode)}`);
    }
    const depth = request.decodeDepth ?? 3;
    if (![1, 2, 3].includes(depth)) throw new Error('Invalid decode depth');

    // A session maps exactly to one UTC period, not to a mode globally.
    const tuning = request.decoderTuning;
    const tuningFingerprint = JSON.stringify(tuning ?? {});
    const id = request.decodeSessionId || request.slotId;
    if (!this.session || this.session.id !== id) {
      const create = this.native.SlottedSession as unknown as
        new (name: string) => MfskNativeSlotHandle;
      this.session = { id, mode, depth, tuningFingerprint, handle: new create(mode), hashVersion: -1, seen: new Set() };
    }
    const session = this.session;
    if (session.mode !== mode || session.depth !== depth || session.tuningFingerprint !== tuningFingerprint) {
      throw new Error('Decode mode/depth/tuning changed inside a native session');
    }

    // Import the receiver snapshot into each fresh slot decoder. A version
    // change during a staged slot also becomes visible before its next stage.
    if (hashSnapshot && session.hashVersion !== hashSnapshot.version) {
      session.handle.preloadCallsigns(hashSnapshot.calls);
      session.hashVersion = hashSnapshot.version;
    }

    const baseFrequency = request.apContext?.frequencyHz;
    const rxHz = baseFrequency !== undefined && Number.isFinite(baseFrequency)
      && baseFrequency >= 100 && baseFrequency <= 5500 ? baseFrequency : undefined;
    session.handle.setParameters(depth, false, rxHz);
    const ap = request.apContext;
    const progress = ap?.qsoProgress ?? 0;
    if (!Number.isInteger(progress) || progress < 0 || progress > 5) {
      throw new Error('Invalid QSO progress');
    }
    session.handle.setApContext(
      ap?.myCall ?? '', ap?.myGrid ?? '',
      ap?.dxCall ?? '', ap?.dxGrid ?? '', progress,
      Boolean(ap?.myCall && ap.dxCall),
    );
    // Operator-specified calls help this QSO, but never enter the RX registry.
    // When AP context changes inside a slot it may be re-applied safely.
    if (ap?.myCall || ap?.dxCall) {
      session.handle.preloadCallsigns([ap.myCall ?? '', ap.dxCall ?? '']
        .filter(call => /^(?=.{2,11}$)(?=.*[A-Z])(?=.*[0-9])[A-Z0-9/]+$/i.test(call)));
    }
    if (tuning && Object.keys(tuning).length > 0) {
      // The deployed native addon must implement the requested features.
      // Failing closed is preferable to silently ignoring UI settings.
      if (typeof session.handle.setFrameOptions !== 'function'
        || (tuning.threads !== undefined && typeof session.handle.setParallelThreads !== 'function')) {
        throw new Error('Native addon does not support advanced decoder tuning');
      }
      if (tuning.threads !== undefined) session.handle.setParallelThreads!(tuning.threads);
      session.handle.setFrameOptions(
        tuning.apMode ?? 'default', tuning.strategy ?? 'default',
        tuning.syncMin, tuning.maxCandidates,
      );
    }

    if (!(request.pcm instanceof ArrayBuffer) || request.pcm.byteLength % 4 !== 0) {
      throw new Error('Decode PCM is not a valid Float32 ArrayBuffer');
    }
    const input = new Float32Array(request.pcm);
    const rate = request.sampleRate;
    if (!Number.isFinite(rate) || rate < 8000 || rate > 192000) {
      throw new Error('Invalid source sample rate');
    }
    if (input.length === 0 || input.length > 192000 * 16) {
      throw new Error('Invalid decode input duration');
    }
    const normalized = rate === 12000 ? input :
      await resampleAudioProfessional(input, rate, 12000, 1);
    if (normalized.length > 12000 * 16 || normalized.some(x => !Number.isFinite(x))) {
      throw new Error('Resampled PCM was invalid');
    }

    const pcm = Buffer.from(normalized.buffer, normalized.byteOffset, normalized.byteLength);
    // Explicit millisecond period identity protects FT4's 7.5 s half-slot.
    let slotStartMs = request.slotStartMs;
    if (slotStartMs === undefined) {
      const suffix = /-(\d{11,16})$/.exec(request.slotId);
      if (suffix) slotStartMs = Number(suffix[1]);
    }
    const periodMs = mode === 'FT8' ? 15000 : 7500;
    if (!Number.isSafeInteger(slotStartMs) || (slotStartMs as number) % periodMs !== 0) {
      throw new Error('Native decode requires exact millisecond UTC slot start');
    }
    const period = (slotStartMs as number) / periodMs;
    if (period < 0 || period > 2147483647) throw new Error('Native period index outside signed 32-bit range');

    const tNative = performance.now();
    // The native FT8 front end recognises its own prefix checkpoints.
    // FT4 has no corresponding prefix API: a complete window is decoded whole.
    const earlyPrefix = mode === 'FT8' && request.decodeStage !== undefined
      && request.decodeStage !== 50
      && !request.decodeFinalWindow && !request.lateRetry;
    // Complete a native prefix sequence through the same API when full audio
    // exists; partial legacy windows still use the whole-frame entry point.
    const staged = mode === 'FT8' && (tuning?.strategy === 'early'
      || ((tuning?.strategy === undefined || tuning.strategy === 'default') && depth > 1));
    const fullPrefix = staged && Boolean(request.decodeFinalWindow) && normalized.length >= 180000;
    const decoded = session.handle.decode(pcm, period, earlyPrefix || fullPrefix);
    const diagnostics = session.handle.frameDiagnostics?.();
    if (diagnostics) this.lastDiagnostics = FrameDecoderDiagnosticsSchema.parse({ ...diagnostics, timestampMs: Date.now() });
    const nativeProcessingTimeMs = performance.now() - tNative;
    // Prefix checkpoints are provisional; only finalized decoded packets
    // publish hash learning effects to the supervising process.
    if (!earlyPrefix) {
      this.learnedCalls = [...new Set(decoded.flatMap(row => row.learnedCallsigns ?? []))];
    }
    const frames: DecodeResult['frames'] = [];
    for (const row of decoded) {
      if (typeof row.text !== 'string' || !row.text.trim()
        || !Number.isFinite(row.frequencyHz) || !Number.isFinite(row.snrDb)
        || !Number.isFinite(row.dtSeconds)) {
        throw new Error('Native decoder returned invalid row');
      }
      // Suppress duplicate candidate deliveries between staged invocations.
      // Keep distinct stations/times on the same audio frequency separate.
      const key = `${row.text.trim()}|${Math.round(row.frequencyHz * 2)}|${Math.round(row.dtSeconds * 100)}`;
      if (session.seen.has(key)) continue;
      session.seen.add(key);
      frames.push({
        message: row.text,
        snr: row.snrDb,
        dt: row.dtSeconds,
        freq: row.frequencyHz,
        confidence: 1,
      });
    }
    const result: DecodeResult = {
      slotId: request.slotId,
      windowIdx: request.windowIdx,
      frames,
      timestamp: request.timestamp,
      processingTimeMs: performance.now() - started,
      nativeProcessingTimeMs,
      decodeDepth: depth,
      windowOffsetMs: request.windowOffsetMs ?? 0,
      ...(request.decodeStage !== undefined ? { decodeStage: request.decodeStage } : {}),
      ...(request.decisionDeadlineMs !== undefined ?
        { late: Date.now() > request.decisionDeadlineMs } : {}),
    };
    if (request.decodeFinalWindow) this.session = null;
    return result;
  }
}
