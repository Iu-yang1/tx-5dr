import { maximumNativeDecodePreferences, Q65ChannelTuningSchema, WsprDecoderTuningSchema, JttyDecoderTuningSchema, type Q65ChannelTuning, type WsprDecoderTuning, type JttyDecoderTuning, type DigitalCodecMode, type Q65Submode } from '@tx5dr/contracts';

export type NativeDigitalMode = Exclude<DigitalCodecMode, 'FT8' | 'FT4'>;

export interface NativeDecodePreferences {
  q65Channel?: Q65ChannelTuning;
  wsprTuning?: WsprDecoderTuning;
  jttyTuning?: JttyDecoderTuning;
  frequencyHz: number;
  toleranceHz: number;
  depth: 1 | 2 | 3;
  q65Submode: Q65Submode;
  /** Null preserves the period-dependent native defaults. */
  q65TimeToleranceSec: number | null;
  q65SyncScore: number | null;
  q65MaxCandidates: number | null;
  averaging: boolean;
  emeDelay: boolean;
  mskShorthand: boolean;
  mskAdaptiveEqualizer: boolean;
  mskMyCall: string;
  mskDxCall: string;
  /** Physical TX is still user-triggered; these only configure the next send. */
  txAudioHz: number;
  q65TxFirst: boolean;
  mskPeriodSeconds: 5 | 10 | 15 | 30;
  mskTxFirst: boolean;
}

export const DECODE_PREFERENCES_CHANGED_EVENT = 'tx5dr:decode-preferences-changed';
const KEY = 'tx5dr.native-digital-rx-preferences.v1';

export const NATIVE_DIGITAL_MODES: NativeDigitalMode[] = ['Q65', 'WSPR', 'MSK144', 'JTTY'];

export const DEFAULT_NATIVE_DECODE_PREFERENCES: Readonly<NativeDecodePreferences> = {
  frequencyHz: 1500,
  toleranceHz: 200,
  depth: 3,
  q65Submode: 'Q65-60B',
  q65TimeToleranceSec: null,
  q65SyncScore: null,
  q65MaxCandidates: null,
  averaging: false,
  emeDelay: false,
  mskShorthand: false,
  mskAdaptiveEqualizer: false,
  mskMyCall: '',
  mskDxCall: '',
  txAudioHz: 1500,
  q65TxFirst: true,
  mskPeriodSeconds: 5,
  mskTxFirst: true,
};

const Q65_SUBMODES = new Set(['Q65-15A', 'Q65-30A', 'Q65-60A', 'Q65-60B', 'Q65-60C',
  'Q65-60D', 'Q65-60E', 'Q65-120D', 'Q65-120E', 'Q65-300A']);

const bounded = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : fallback;
const optionalBounded = (value: unknown, min: number, max: number): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;

export function normalizeNativeDecodePreferences(candidate: unknown): NativeDecodePreferences {
  const entry = (candidate && typeof candidate === 'object' && !Array.isArray(candidate))
    ? candidate as Record<string, unknown> : {};
  const defaults = DEFAULT_NATIVE_DECODE_PREFERENCES;
  const depth = bounded(entry.depth, 1, 3, defaults.depth);
  const q65 = entry.q65Submode;
  const q65Channel = Q65ChannelTuningSchema.safeParse(entry.q65Channel);
  const wsprTuning = WsprDecoderTuningSchema.safeParse(entry.wsprTuning);
  const jttyTuning = JttyDecoderTuningSchema.safeParse(entry.jttyTuning);
  return {
    ...(q65Channel.success ? { q65Channel: q65Channel.data } : {}),
    ...(wsprTuning.success ? { wsprTuning: wsprTuning.data } : {}),
    ...(jttyTuning.success ? { jttyTuning: jttyTuning.data } : {}),
    frequencyHz: bounded(entry.frequencyHz, 100, 5500, defaults.frequencyHz),
    toleranceHz: bounded(entry.toleranceHz, 1, 5000, defaults.toleranceHz),
    depth: Math.round(depth) as 1 | 2 | 3,
    q65Submode: typeof q65 === 'string' && Q65_SUBMODES.has(q65) ? q65 as Q65Submode : defaults.q65Submode,
    q65TimeToleranceSec: optionalBounded(entry.q65TimeToleranceSec,1,150),
    q65SyncScore: optionalBounded(entry.q65SyncScore,0.01,1),
    q65MaxCandidates: typeof entry.q65MaxCandidates === 'number' && Number.isInteger(entry.q65MaxCandidates)
      ? optionalBounded(entry.q65MaxCandidates,1,64) : null,
    averaging: entry.averaging === true,
    emeDelay: entry.emeDelay === true,
    mskShorthand: entry.mskShorthand === true,
    mskAdaptiveEqualizer: entry.mskAdaptiveEqualizer === true,
    mskMyCall: typeof entry.mskMyCall === 'string' ? entry.mskMyCall.trim().toUpperCase().slice(0, 12) : '',
    mskDxCall: typeof entry.mskDxCall === 'string' ? entry.mskDxCall.trim().toUpperCase().slice(0, 12) : '',
    txAudioHz: Math.round(bounded(entry.txAudioHz, 100, 5500, defaults.txAudioHz)),
    q65TxFirst: entry.q65TxFirst !== false,
    mskPeriodSeconds: [5, 10, 15, 30].includes(entry.mskPeriodSeconds as number)
      ? entry.mskPeriodSeconds as 5 | 10 | 15 | 30 : defaults.mskPeriodSeconds,
    mskTxFirst: entry.mskTxFirst !== false,
  };
}

export function loadNativeDecodePreferences(mode: NativeDigitalMode): NativeDecodePreferences {
  try {
    if (typeof localStorage === 'undefined') return maximumNativeDecodePreferences(mode);
    const all = JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, unknown>;
    return all[mode] === undefined ? maximumNativeDecodePreferences(mode) : normalizeNativeDecodePreferences(all[mode]);
  } catch {
    return maximumNativeDecodePreferences(mode);
  }
}

export function saveNativeDecodePreferences(mode: NativeDigitalMode, prefs: NativeDecodePreferences): void {
  const normalized = normalizeNativeDecodePreferences(prefs);
  // Do not modify the active radio engine here. The receiver toolbar owns Apply RX.
  if (typeof localStorage === 'undefined') return;
  let all: Record<string, unknown> = {};
  try { all = JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, unknown>; }
  catch { /* replace invalid stored data */ }
  localStorage.setItem(KEY, JSON.stringify({ ...all, [mode]: normalized }));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DECODE_PREFERENCES_CHANGED_EVENT, { detail: { mode } }));
  }
}
