import type { AudioInputSignalType, CapabilityState, CoreRadioCapabilities, EngineMode, FrequencyState } from '@tx5dr/contracts';
import { subject as caslSubject } from '@casl/ability';

export interface FrequencyOptionLike {
  key: string;
  mode: string;
}

/** The same dial frequency may be valid for several digital modes. */
export function getPresetFrequencyOptionKey(preset: { mode: string; frequency: number }): string {
  return `${preset.mode}:${preset.frequency}`;
}

/** Match presets to the active engine, not a potentially stale digital sub-mode. */
export function resolveOperatingPresetMode(
  engineMode: EngineMode | null | undefined,
  currentModeName: string | null | undefined,
): string | null {
  return resolveFrequencyMode(engineMode, currentModeName ?? undefined);
}

export interface MonitorActivationCtaState {
  shouldShowActivationCta: boolean;
  hasUserActivation: boolean;
}

export function resolveOperatingStateDisplayFrequency(
  snapshot: FrequencyState | null | undefined,
  fallback: number | null | undefined,
): number | null {
  // The snapshot is the Store's canonical operating-state projection. When
  // readback is unavailable, its logical target is still newer than any
  // legacy fallback kept by the reducer, so prefer `frequency` before that
  // fallback. This is what lets pending/mismatch states render immediately
  // without reverting to the previous dial value.
  const frequency = snapshot?.observedFrequency ?? snapshot?.frequency ?? fallback;
  return typeof frequency === 'number' && Number.isFinite(frequency) && frequency > 0
    ? frequency
    : null;
}

export function isAudioMonitorAvailableForInputSignal(
  inputSignalType: AudioInputSignalType | undefined,
): boolean {
  return inputSignalType !== 'icom-12k-if';
}

export function isCoreCapabilityAvailable(
  coreCapabilities: CoreRadioCapabilities | null | undefined,
  capability: keyof CoreRadioCapabilities,
): boolean {
  return coreCapabilities?.[capability] !== false;
}

export function canWriteRadioFrequency(
  canSetFrequency: boolean,
  coreCapabilities: CoreRadioCapabilities | null | undefined,
): boolean {
  return canSetFrequency && isCoreCapabilityAvailable(coreCapabilities, 'writeFrequency');
}

export interface AbilityLike {
  can(action: string, subject: unknown): boolean;
}

export function canExecuteRadioFrequency(
  ability: AbilityLike,
  frequency: number | null | undefined,
): boolean {
  if (typeof frequency !== 'number' || !Number.isFinite(frequency) || frequency <= 0) {
    return false;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ability.can('execute', caslSubject('RadioFrequency', { frequency: Math.round(frequency) }) as any);
}

export function shouldShowAutoTunerShortcut(
  radioConnected: boolean,
  canControlRadio: boolean,
  tunerSwitchCapability: CapabilityState | null | undefined,
): boolean {
  return radioConnected
    && canControlRadio
    && tunerSwitchCapability?.supported === true;
}

export function shouldShowAntennaTuneEntry(
  radioConnected: boolean,
  canControlRadio: boolean,
): boolean {
  return radioConnected && canControlRadio;
}

export function shouldShowRadioControlEntry(
  radioConnected: boolean,
  canControlRadio: boolean,
): boolean {
  return radioConnected && canControlRadio;
}

export function isFakeFrequencySupportedMode(
  engineMode: EngineMode | null | undefined,
  currentModeName: string | null | undefined,
): boolean {
  return engineMode === 'digital' && (currentModeName === 'FT8' || currentModeName === 'FT4');
}

export function shouldShowFakeFrequencyEntry(
  radioConnected: boolean,
  canControlRadio: boolean,
  radioConfigType: string | null | undefined,
  engineMode: EngineMode | null | undefined,
  currentModeName: string | null | undefined,
): boolean {
  return radioConnected
    && canControlRadio
    && !!radioConfigType
    && radioConfigType !== 'none'
    && isFakeFrequencySupportedMode(engineMode, currentModeName);
}

export function resolveFrequencyMode(engineMode: EngineMode | null | undefined, name?: string): string | null {
  switch (engineMode) {
    case 'cw': return 'CW';
    case 'rtty': return 'RTTY';
    case 'voice': return 'VOICE';
    case 'image': return name === 'SSTV' || name === 'FAX' ? name : null;
    case 'digital': return name && ['FT4', 'FT8', 'Q65', 'MSK144', 'JTTY', 'WSPR'].includes(name) ? name : null;
    default: return null;
  }
}

export function filterDigitalFrequencyOptions<T extends FrequencyOptionLike>(
  availableFrequencies: T[],
  currentModeName: string | null | undefined,
  customFrequencyOption?: T | null,
): T[] {
  let filtered = currentModeName
    ? availableFrequencies.filter(freq => freq.mode === currentModeName)
    : availableFrequencies.filter(freq => freq.mode !== 'VOICE');

  if (customFrequencyOption) {
    const exists = filtered.some(freq => freq.key === customFrequencyOption.key);
    if (!exists) {
      filtered = [customFrequencyOption, ...filtered];
    }
  }

  return filtered;
}

export function deriveMonitorActivationCtaState(
  isVoiceMode: boolean,
  isConnected: boolean,
  isPlaying: boolean,
  hasActivatedPlaybackThisSession: boolean,
): MonitorActivationCtaState {
  const shouldShowActivationCta = isVoiceMode
    && isConnected
    && !isPlaying
    && !hasActivatedPlaybackThisSession;

  return {
    shouldShowActivationCta,
    hasUserActivation: typeof document !== 'undefined'
      ? Boolean((document as Document & {
        userActivation?: { hasBeenActive?: boolean };
      }).userActivation?.hasBeenActive)
      : false,
  };
}
