import { useTranslation } from 'react-i18next';
import { FT8RS_PROFILES, type Ft8Decoder } from '@tx5dr/contracts';

export function Ft8ReceiverSettings({ value, disabled, onChange }: {
  value: Ft8Decoder;
  disabled?: boolean;
  onChange: (value: Ft8Decoder) => void;
}) {
  const { t } = useTranslation('common');
  const inputClass = 'w-full rounded-md border border-default-300 bg-content1 px-2 py-1.5 text-sm';
  return <div className="space-y-2">
    <label className="flex flex-col gap-1 text-sm">
      {t('digitalQuick.ft8Receiver')}
      <select className={inputClass} disabled={disabled} value={value.backend}
        onChange={event => onChange(event.target.value === 'ft8rs'
          ? { backend: 'ft8rs', profile: 'wsjtx-plus' }
          : { backend: 'mfsk-native' })}>
        <option value="mfsk-native">MFSK Core</option>
        <option value="ft8rs">ft8rs</option>
      </select>
    </label>
    {value.backend === 'ft8rs' && <>
      <label className="flex flex-col gap-1 text-sm">
        {t('digitalQuick.ft8Profile')}
        <select className={inputClass} disabled={disabled} value={value.profile}
          onChange={event => {
            const profile = FT8RS_PROFILES.find(item => item === event.target.value);
            if (!profile) return;
            onChange(profile === 'dx'
              ? { backend: 'ft8rs', profile, dxCall: value.profile === 'dx' ? value.dxCall : '' }
              : { backend: 'ft8rs', profile });
          }}>
          {FT8RS_PROFILES.map(profile => <option key={profile} value={profile}>{profile}</option>)}
        </select>
      </label>
      {value.profile === 'dx' && <label className="flex flex-col gap-1 text-sm">
        {t('digitalQuick.ft8DxCall')}
        <input className={inputClass} disabled={disabled} value={value.dxCall} maxLength={11}
          onChange={event => onChange({ ...value, dxCall: event.target.value.toUpperCase() })} />
      </label>}
    </>}
    <p className="text-xs text-default-500">{t('digitalQuick.ft8ReceiverHint')}</p>
  </div>;
}
