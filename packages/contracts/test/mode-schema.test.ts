import { describe, expect, it } from 'vitest';
import { MODES, FT4_WINDOW_PRESETS, FT8_WINDOW_PRESETS, DEFAULT_DECODE_WINDOW_SETTINGS, DecodeWindowSettingsSchema, resolveFt8rsPreset, resolveWindowTiming } from '../src/schema/mode.schema';

describe('MODES.FT4 timing constants', () => {
  it('aligns FT4 transmitTiming with WSJT-X standard (T+0.5s signal start)', () => {
    expect(MODES.FT4.transmitTiming).toBe(500);
  });

  it('keeps FT4 encodeAdvance large enough to finish encode before transmit', () => {
    // FT4 slot is 7.5s; encoder takes 100-200ms. encodeStart must fire BEFORE
    // transmitStart with enough slack for AudioMixer to schedule playback.
    expect(MODES.FT4.encodeAdvance).toBeGreaterThanOrEqual(200);
    expect(MODES.FT4.encodeAdvance).toBeLessThan(MODES.FT4.transmitTiming);
  });

  it('keeps FT4 windowTiming dual-pass with an early decode', () => {
    expect(MODES.FT4.windowTiming).toEqual([-1500, 0]);
  });

  it('keeps FT4 slot length at the WSJT-X standard 7.5s', () => {
    expect(MODES.FT4.slotMs).toBe(7500);
  });
});

describe('decode depth defaults', () => {
  it('keeps the application default at WSJT-X Deep (3)', () => {
    expect(MODES.FT8).toBeDefined();
    expect(DEFAULT_DECODE_WINDOW_SETTINGS.decodeDepth).toBe(3);
  });
});

describe('MODES.FT8 timing constants (regression guard)', () => {
  it('keeps FT8 untouched at WSJT-X standard 500ms / encodeAdvance 0', () => {
    expect(MODES.FT8.transmitTiming).toBe(500);
    expect(MODES.FT8.encodeAdvance).toBe(0);
    expect(MODES.FT8.slotMs).toBe(15000);
  });

  it('keeps FT8 balanced window preset at WSJT-X 3-pass schedule', () => {
    expect(FT8_WINDOW_PRESETS.balanced).toEqual([-3200, -1500, -300]);
  });
});

describe('FT4_WINDOW_PRESETS', () => {
  it('exposes maximum / balanced / lightweight in monotonically increasing order', () => {
    for (const [preset, timings] of Object.entries(FT4_WINDOW_PRESETS)) {
      const sorted = [...timings].sort((a, b) => a - b);
      expect(timings, `${preset} should be already sorted ascending`).toEqual(sorted);
    }
  });

  it('balanced preset keeps an early pass so next-cycle encodeStart sees fresh decodes', () => {
    expect(FT4_WINDOW_PRESETS.balanced.some((o) => o < 0)).toBe(true);
  });
});

describe('per-mode native decoder tuning contract', () => {
  it('accepts independent FT8/FT4 depths with real DSP knobs', () => {
    const parsed = DecodeWindowSettingsSchema.parse({
      decodeDepth: 3,
      ft8: { preset:'balanced', decodeDepth:1,
        tuning:{threads:4,apMode:'cq-only',strategy:'sic3',syncMin:1.2,maxCandidates:250} },
      ft4: { preset:'balanced', decodeDepth:2,
        tuning:{threads:1,apMode:'off',strategy:'sic2'} },
    });
    expect(parsed.ft8?.decodeDepth).toBe(1);
    expect(parsed.ft4?.decodeDepth).toBe(2);
    expect(parsed.ft8?.tuning?.strategy).toBe('sic3');
  });
  it('rejects invalid thread counts, FT4 early strategy and out-of-range sync parameters', () => {
    const cases = [
      {ft8:{preset:'balanced',tuning:{threads:9}}},
      {ft8:{preset:'balanced',tuning:{syncMin:0}}},
      {ft8:{preset:'balanced',tuning:{maxCandidates:1001}}},
      {ft8:{preset:'balanced',tuning:{apMode:'unsafe'}}},
      {ft4:{preset:'balanced',tuning:{strategy:'early'}}},
    ];
    for (const input of cases) expect(DecodeWindowSettingsSchema.safeParse(input).success).toBe(false);
  });
});

it('maximum windows cover the native FT8 checkpoints and full FT4 signal', () => {
  expect(FT8_WINDOW_PRESETS.maximum).toEqual([-3180, -1450, 0]);
  expect(FT4_WINDOW_PRESETS.maximum).toEqual([-900, 0]);
  expect((15000 + FT8_WINDOW_PRESETS.maximum[0]) * 12).toBeGreaterThanOrEqual(141696);
  expect((15000 + FT8_WINDOW_PRESETS.maximum[1]) * 12).toBeGreaterThanOrEqual(162432);
});

it('defaults both frame modes to maximum search and full AP', () => {
  expect(DEFAULT_DECODE_WINDOW_SETTINGS.ft8).toMatchObject({ preset:'maximum',decodeDepth:3,tuning:{threads:4,apMode:'full',strategy:'early'} });
  expect(DEFAULT_DECODE_WINDOW_SETTINGS.ft4).toMatchObject({ preset:'maximum',decodeDepth:3,tuning:{threads:4,apMode:'full',strategy:'sic3'} });
});

it('selects FT8RS tiers independently of MFSK mode depth and timing', () => {
  const max = { backend: 'ft8rs', profile: 'hybrid' } as const;
  const min = { backend: 'ft8rs', profile: 'wsjtx' } as const;
  expect(resolveFt8rsPreset(max)).toMatchObject({ decodeDepth: 3, profile: 'hybrid', windows: FT8_WINDOW_PRESETS.balanced });
  expect(resolveFt8rsPreset(min)).toMatchObject({ decodeDepth: 1, profile: 'wsjtx', windows: FT8_WINDOW_PRESETS.minimum });
  const settings = { ...DEFAULT_DECODE_WINDOW_SETTINGS, ft8Decoder: min };
  expect(resolveWindowTiming('FT8', settings)).toEqual(FT8_WINDOW_PRESETS.minimum);
  expect(resolveWindowTiming('FT4', settings)).toEqual(FT4_WINDOW_PRESETS.maximum);
  expect(resolveWindowTiming('FT8', DEFAULT_DECODE_WINDOW_SETTINGS)).toEqual(FT8_WINDOW_PRESETS.maximum);
});
