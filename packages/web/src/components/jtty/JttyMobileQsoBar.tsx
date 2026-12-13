import { LabeledInput } from '../common/ForkFormFields';
import { useTranslation } from 'react-i18next';
import { jttyQsoDraftStore, useJttyQSODraft } from '../../store/jttyQsoDraftStore';

/** Compact draft fields on the receive tab; logging remains an explicit action in QSO Log. */
export function JttyMobileQsoBar() {
  const { t } = useTranslation('radio');
  const { hisCallsign, rrst } = useJttyQSODraft();
  return <div className="grid grid-cols-2 gap-2 rounded-xl border border-separator bg-surface-secondary p-2">
    <LabeledInput size="sm" label={t('jtty.workbench.dxCall')} value={hisCallsign}
      onValueChange={jttyQsoDraftStore.setHisCallsign} />
    <LabeledInput size="sm" label={t('jtty.workbench.receivedReport')} value={rrst}
      onValueChange={jttyQsoDraftStore.setRrst} />
  </div>;
}
