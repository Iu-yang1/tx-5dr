import { useState } from 'react';
import { Button } from '@heroui/react';
import { LabeledInput } from '../common/ForkFormFields';
import { useTranslation } from 'react-i18next';
import { useJtty } from '../../hooks/useJtty';

/** Whole-message TX only. Editing the buffer does not start RF transmission. */
export function JttyTxBuffer() {
  const { t } = useTranslation('radio');
  const { afHz, setAfHz, canTransmit, txBusy, txPhase, txError, send, stop } = useJtty();
  const [text, setText] = useState('');
  const busy = txBusy || txPhase === 'processing' || txPhase === 'transmitting';
  const transmit = () => { void send(text); };
  return <div className="space-y-2 rounded-xl border border-separator bg-surface-secondary p-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs font-semibold">{t('jtty.workbench.txBuffer')}</span>
      <span role="status" className="text-xs text-muted" data-testid="jtty-tx-phase">
        {t('jtty.workbench.phase.' + txPhase)}
      </span>
      <LabeledInput size="sm" type="number" min={100} max={5500} step={1}
        className="max-w-32" aria-label={t('jtty.workbench.af')} endContent="Hz"
        value={afHz} onValueChange={setAfHz} />
    </div>
    <textarea value={text} onChange={event => setText(event.target.value)}
      aria-label={t('jtty.workbench.txBuffer')}
      placeholder={t('jtty.workbench.txPlaceholder')}
      maxLength={64} rows={2} disabled={busy}
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
          event.preventDefault();
          if (canTransmit && !busy && text.trim()) transmit();
        }
      }}
      className="w-full resize-y rounded-lg border border-border bg-surface p-2 font-mono text-sm focus-visible:outline-2 focus-visible:outline-accent" />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-[11px] text-muted">{text.length}/64</span>
      <div className="flex gap-2">
        <Button size="sm" variant="primary" isDisabled={!canTransmit || busy || !text.trim()}
          onPress={transmit}>{t('jtty.workbench.send')}</Button>
        <Button size="sm" variant="danger-soft" isDisabled={!busy}
          onPress={() => void stop()}>{t('jtty.workbench.stop')}</Button>
      </div>
    </div>
    {txError && <p role="alert" className="text-xs text-danger">{txError === 'invalid' ? t('jtty.workbench.invalidTx') : txError}</p>}
  </div>;
}
