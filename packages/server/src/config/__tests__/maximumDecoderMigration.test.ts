import { describe, it, expect } from 'vitest';
import { DEFAULT_NATIVE_DECODE_PREFERENCES, maximumNativeDecodePreferences } from '@tx5dr/contracts';
import type { AppConfig } from '../config-manager.js';
import { migrateMaximumDecoderDefaults } from '../maximumDecoderMigration.js';

describe('maximum decoder defaults upgrade', () => {
  it('resets RX decode policy once, preserves station and TX fields, and survives reload', () => {
    const saved = { ...DEFAULT_NATIVE_DECODE_PREFERENCES, frequencyHz: 1900, txAudioHz: 1750,
      depth: 1 as const, q65Submode: 'Q65-120D' as const, emeDelay:true, mskMyCall:'BG5JSU', mskDxCall:'HB9Q',
      mskPeriodSeconds: 30 as const, q65TxFirst: false };
    const config: Partial<AppConfig> = {
      decodeWindowSettings: { decodeDepth:1, ft8:{preset:'custom',customWindowTiming:[-200]}, ft4:{preset:'lightweight'} },
      nativeDecodePreferences:{revision:7,preferences:{Q65:saved,WSPR:saved,MSK144:saved,JTTY:saved}},
      activeProfileId:'station-1',
    };
    expect(migrateMaximumDecoderDefaults(config)).toBe(true);
    expect(config.nativeDecoderMaximumMigrationV1).toBe(true);
    expect(config.decodeWindowSettings?.ft8).toMatchObject({preset:'maximum',decodeDepth:3,tuning:{apMode:'full'}});
    expect(config.decodeWindowSettings?.ft4?.preset).toBe('maximum');
    expect(config.nativeDecodePreferences?.revision).toBe(8);
    for (const mode of ['Q65','WSPR','MSK144','JTTY'] as const) {
      expect(config.nativeDecodePreferences?.preferences[mode]).toMatchObject({
        frequencyHz:1900,txAudioHz:1750,depth:3,q65Submode:'Q65-120D',emeDelay:true,
        mskMyCall:'BG5JSU',mskDxCall:'HB9Q',mskPeriodSeconds:30,q65TxFirst:false,
      });
    }
    expect(config.nativeDecodePreferences?.preferences.Q65).toMatchObject({averaging:true,q65MaxCandidates:64});
    expect(config.nativeDecodePreferences?.preferences.WSPR.wsprTuning).toEqual(maximumNativeDecodePreferences('WSPR').wsprTuning);
    expect(config.activeProfileId).toBe('station-1');
    config.decodeWindowSettings!.ft8!.preset='balanced';
    config.nativeDecodePreferences!.preferences.Q65.depth=1;
    const reloaded=JSON.parse(JSON.stringify(config)) as Partial<AppConfig>;
    const before=JSON.stringify(reloaded);
    expect(migrateMaximumDecoderDefaults(reloaded)).toBe(false);
    expect(JSON.stringify(reloaded)).toBe(before);
  });
  it('uses the same maximum defaults on fresh installations', () => {
    const config: Partial<AppConfig>={};
    expect(migrateMaximumDecoderDefaults(config)).toBe(true);
    for (const mode of ['Q65','WSPR','MSK144','JTTY'] as const)
      expect(config.nativeDecodePreferences?.preferences[mode]).toEqual(maximumNativeDecodePreferences(mode));
  });
});
