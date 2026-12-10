import { z } from 'zod';
import { Q65SubmodeSchema } from './digital-codec.schema.js';

/** Station-wide native RX/TX preferences. Clients never own the receiver lifecycle. */
export const NativeDigitalModeSchema = z.enum(['Q65', 'WSPR', 'MSK144', 'JTTY']);
export type NativeDigitalMode = z.infer<typeof NativeDigitalModeSchema>;

export const Q65ChannelTuningSchema = z.object({
  driftBins: z.number().int().min(0).max(50).optional(),
  fading: z.object({ model: z.enum(['gaussian', 'lorentzian']), b90Ts: z.number().finite().positive() }).strict().optional(),
}).strict();
export const WsprDecoderTuningSchema = z.object({
  maxCyclesPerBit: z.number().int().min(1).max(100000).optional(),
  maxCandidates: z.number().int().min(1).max(1000).optional(),
  osdDepth: z.number().int().min(-1).max(5).optional(),
  passes: z.number().int().min(1).max(3).optional(),
}).strict();
export const JttyDecoderTuningSchema = z.object({
  toleranceHz: z.number().finite().min(1).max(500).optional(),
  rawFirst: z.boolean().optional(),
  sequential: z.boolean().optional(),
  carry: z.boolean().optional(),
}).strict();
export type Q65ChannelTuning = z.infer<typeof Q65ChannelTuningSchema>;
export type WsprDecoderTuning = z.infer<typeof WsprDecoderTuningSchema>;
export type JttyDecoderTuning = z.infer<typeof JttyDecoderTuningSchema>;

export const NativeDecodePreferencesSchema = z.object({
  q65Channel: Q65ChannelTuningSchema.optional(),
  wsprTuning: WsprDecoderTuningSchema.optional(),
  jttyTuning: JttyDecoderTuningSchema.optional(),
  frequencyHz: z.number().finite().min(100).max(5500),
  toleranceHz: z.number().finite().min(1).max(5000),
  depth: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  q65Submode: Q65SubmodeSchema,
  q65TimeToleranceSec: z.number().finite().min(1).max(150).nullable(),
  q65SyncScore: z.number().finite().min(0.01).max(1).nullable(),
  q65MaxCandidates: z.number().int().min(1).max(64).nullable(),
  averaging: z.boolean(),
  emeDelay: z.boolean(),
  mskShorthand: z.boolean(),
  mskAdaptiveEqualizer: z.boolean(),
  mskMyCall: z.union([
    z.literal(''), z.string().trim().toUpperCase().regex(/^[A-Z0-9/]{3,12}$/),
  ]),
  mskDxCall: z.union([
    z.literal(''), z.string().trim().toUpperCase().regex(/^[A-Z0-9/]{3,12}$/),
  ]),
  txAudioHz: z.number().finite().min(100).max(5500),
  q65TxFirst: z.boolean(),
  mskPeriodSeconds: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(30)]),
  mskTxFirst: z.boolean(),
}).strict();
export type NativeDecodePreferences = z.infer<typeof NativeDecodePreferencesSchema>;

export const DEFAULT_NATIVE_DECODE_PREFERENCES: NativeDecodePreferences = {
  frequencyHz: 1500, toleranceHz: 200, depth: 3, q65Submode: 'Q65-60B',
  q65TimeToleranceSec: null, q65SyncScore: null, q65MaxCandidates: null,
  averaging: false, emeDelay: false,
  mskShorthand: false, mskAdaptiveEqualizer: false, mskMyCall: '', mskDxCall: '',
  txAudioHz: 1500, q65TxFirst: true, mskPeriodSeconds: 5, mskTxFirst: true,
};

/** Strongest supported default search per mode, independent of station/RF settings.
 * Do not select a propagation model, change TX, or invent callsigns.
 */
export function maximumNativeDecodePreferences(
  mode: NativeDigitalMode,
  previous: NativeDecodePreferences = DEFAULT_NATIVE_DECODE_PREFERENCES,
): NativeDecodePreferences {
  const p: NativeDecodePreferences = { ...previous, depth: 3 };
  switch (mode) {
    case 'Q65':
      return { ...p, averaging: true, q65TimeToleranceSec: null, q65SyncScore: null,
        q65MaxCandidates: 64, q65Channel: {} };
    case 'WSPR':
      return { ...p, wsprTuning: { maxCyclesPerBit: 100000, maxCandidates: 1000, osdDepth: 5, passes: 3 } };
    case 'MSK144':
      return { ...p, mskAdaptiveEqualizer: true, mskShorthand: true };
    case 'JTTY':
      return { ...p, jttyTuning: { toleranceHz: 50, rawFirst: true, sequential: false, carry: true } };
  }
}

export const NATIVE_DIGITAL_MODES = NativeDigitalModeSchema.options;
export const NativeDecodePreferencesStateSchema = z.object({
  revision: z.number().int().nonnegative(),
  preferences: z.record(NativeDigitalModeSchema, NativeDecodePreferencesSchema),
});
export type NativeDecodePreferencesState = z.infer<typeof NativeDecodePreferencesStateSchema>;

export const UpdateNativeDecodePreferencesSchema = z.object({
  mode: NativeDigitalModeSchema,
  expectedRevision: z.number().int().nonnegative(),
  preferences: NativeDecodePreferencesSchema,
}).strict();
