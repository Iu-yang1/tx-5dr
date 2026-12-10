import {
  DEFAULT_DECODE_WINDOW_SETTINGS, NativeDecodePreferencesSchema,
  NATIVE_DIGITAL_MODES, maximumNativeDecodePreferences,
} from '@tx5dr/contracts';
import type { AppConfig } from './config-manager.js';

/**
 * Apply exactly once, before defaults are merged into the loaded config.
 * The caller persists the marker and all six preferences in one store write.
 */
export function migrateMaximumDecoderDefaults(config: Partial<AppConfig>): boolean {
  if (config.nativeDecoderMaximumMigrationV1 === true) return false;
  const previous = config.nativeDecodePreferences;
  config.decodeWindowSettings = structuredClone(DEFAULT_DECODE_WINDOW_SETTINGS);
  const preferences = Object.fromEntries(NATIVE_DIGITAL_MODES.map(mode => {
    const saved = NativeDecodePreferencesSchema.safeParse(previous?.preferences?.[mode]);
    return [mode, maximumNativeDecodePreferences(mode, saved.success ? saved.data : undefined)];
  })) as NonNullable<AppConfig['nativeDecodePreferences']>['preferences'];
  const revision = previous?.revision;
  config.nativeDecodePreferences = {
    revision: typeof revision === 'number' && Number.isSafeInteger(revision) && revision >= 0 ? revision + 1 : 1,
    preferences,
  };
  config.nativeDecoderMaximumMigrationV1 = true;
  return true;
}
