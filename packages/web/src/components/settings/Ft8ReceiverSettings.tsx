import { useTranslation } from 'react-i18next';
import { resolveFt8rsPreset, type Ft8Decoder } from '@tx5dr/contracts';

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
          ? { backend: 'ft8rs', profile: 'hybrid' }
          : { backend: 'mfsk-native' })}>
        <option value="mfsk-native">MFSK Core</option>
        <option value="ft8rs">ft8rs</option>
      </select>
    </label>
    {value.backend === 'ft8rs' && <label className="flex flex-col gap-1 text-sm">
      {t('digitalQuick.ft8Profile')}
      <select className={inputClass} disabled={disabled} value={resolveFt8rsPreset(value)?.profile ?? 'hybrid'}
        onChange={event => onChange({ backend: 'ft8rs', profile: event.target.value === 'wsjtx' ? 'wsjtx' : 'hybrid' })}>
        <option value="hybrid">{t('digitalQuick.ft8rsMaximum')}</option>
        <option value="wsjtx">{t('digitalQuick.ft8rsMinimum')}</option>
      </select>
    </label>}
    <p className="text-xs text-default-500">{t('digitalQuick.ft8ReceiverHint')}</p>
  </div>;
}
