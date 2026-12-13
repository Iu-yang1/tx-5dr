import { useCallback, useEffect, useState } from 'react';
import { Q65SubmodeSchema } from '@tx5dr/contracts';
import { api } from '@tx5dr/core';
import { useSettingsDraft } from './settingsDraft';
import { useCan } from '../../store/authStore';
import { useTranslation } from 'react-i18next';
import {
  loadNativeDecodePreferences, NATIVE_DIGITAL_MODES, saveNativeDecodePreferences,
  type NativeDecodePreferences, type NativeDigitalMode,
} from '../radio/digital/digitalDecodePreferences';

const inputClass = 'w-full min-w-0 rounded-lg border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-accent';
const labelClass = 'flex flex-col gap-1 text-xs text-muted';

interface NativeNumberInputProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onCommit: (value: number) => void;
}

function NativeNumberInput({ label, value, min, max, step = 1, onCommit }: NativeNumberInputProps) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => { setDraft(String(value)); }, [value]);
  const commit = () => {
    const number = Number(draft);
    if (draft.trim() && Number.isFinite(number) && (step !== 1 || Number.isInteger(number)) && number >= min && number <= max) {
      onCommit(number);
    } else {
      setDraft(String(value));
    }
  };
  return <label className={labelClass}>{label}
    <input className={inputClass} aria-label={label} type="number" step={step}
      min={min} max={max} value={draft} onChange={event => setDraft(event.target.value)}
      onBlur={commit} onKeyDown={event => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }} />
  </label>;
}

interface DigitalDecodePreferencesPanelProps {
  fixedMode?: NativeDigitalMode;
  compact?: boolean;
  unifiedSave?: boolean;
}

export function DigitalDecodePreferencesPanel({ fixedMode, compact = false, unifiedSave = false }: DigitalDecodePreferencesPanelProps = {}) {
  const { t } = useTranslation('common');
  const [selectedMode, setMode] = useState<NativeDigitalMode>('Q65');
  const mode = fixedMode ?? selectedMode;
  const [values, setValues] = useState<Record<NativeDigitalMode, NativeDecodePreferences>>(
    () => Object.fromEntries(
      NATIVE_DIGITAL_MODES.map(item => [item, loadNativeDecodePreferences(item)]),
    ) as Record<NativeDigitalMode, NativeDecodePreferences>,
  );
  const value = values[mode];
  const canEdit = useCan('execute', 'ModeSwitch');
  const [original, setOriginal] = useState<typeof values | null>(null);
  const [revision, setRevision] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const modified = original !== null && JSON.stringify(value) !== JSON.stringify(original[mode]);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSaved(false);
    try {
      const latest = await api.getNativeDecodePreferences();
      const preferences = latest.preferences as Record<NativeDigitalMode, NativeDecodePreferences>;
      setRevision(latest.revision);
      setOriginal(preferences);
      setValues(preferences);
      // Compatibility cache for TX controls outside this panel. Reading cache
      // is allowed; only the explicit server save may apply RX configuration.
      for (const name of NATIVE_DIGITAL_MODES) {
        saveNativeDecodePreferences(name, preferences[name]);
      }
    } catch {
      setRevision(null);
      setError(t('digitalQuick.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void reload(); }, [reload]);

  const update = (partial: Partial<NativeDecodePreferences>) => {
    setSaved(false);
    setValues(current => ({ ...current, [mode]: { ...current[mode], ...partial } }));
  };

  const dirtyModes = original ? NATIVE_DIGITAL_MODES.filter(name => JSON.stringify(values[name]) !== JSON.stringify(original[name])) : [];
  const save = async (all = false) => {
    const modes = all ? dirtyModes : modified ? [mode] : [];
    if (!modes.length) return;
    if (revision === null || !canEdit || busy) throw new Error(t('system.nativeDecode.saveFailed'));
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      let expectedRevision = revision;
      for (const name of modes) {
        const updated = await api.updateNativeDecodePreferences({
          mode: name, expectedRevision, preferences: values[name],
        });
        const current = updated.preferences as Record<NativeDigitalMode, NativeDecodePreferences>;
        expectedRevision = updated.revision;
        setRevision(expectedRevision);
        setOriginal(current);
        setValues(draft => ({ ...draft, [name]: current[name] }));
        saveNativeDecodePreferences(name, current[name]);
      }
      setSaved(true);
    } catch (cause) {
      setError(t('system.nativeDecode.saveFailed'));
      if (all) throw cause;
    } finally {
      setBusy(false);
    }
  };
  useSettingsDraft({
    isDirty: unifiedSave && dirtyModes.length > 0,
    save: () => save(true),
    discard: () => { if (original) setValues(original); setError(null); setSaved(false); },
  });

  const numberInput = (
    label: string, field: 'frequencyHz' | 'toleranceHz' | 'txAudioHz', min: number, max: number,
  ) => <NativeNumberInput key={field} label={label} value={value[field]} min={min} max={max}
    onCommit={number => { if (number !== value[field]) update({ [field]: number }); }} />;

  return <section className="min-w-0 space-y-4" aria-label={t('system.nativeDecode.aria')}>
    {!compact && <div>
      <h4 className="text-sm font-semibold">{t('system.nativeDecode.title')}</h4>
      <p className="mt-1 text-xs leading-5 text-muted">
        {t('system.nativeDecode.description')}
      </p>
    </div>}
    {!fixedMode && <div className="flex flex-wrap gap-2" role="group" aria-label={t('system.nativeDecode.mode')}>
      {NATIVE_DIGITAL_MODES.map(item =>
        <button key={item} type="button" aria-pressed={mode === item}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${mode === item
            ? 'bg-accent text-accent-foreground' : 'border border-border bg-surface text-muted'}`}
          onClick={() => setMode(item)}>{item}</button>)}
    </div>}
    <fieldset disabled={loading || busy || !canEdit || revision === null} className="min-w-0 space-y-3 disabled:opacity-70">
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {numberInput(t('system.nativeDecode.rxCentreHz'), 'frequencyHz', 100, 5500)}
      {mode !== 'JTTY' && mode !== 'WSPR' && numberInput(t('system.nativeDecode.toleranceHz'),
        'toleranceHz', 1, mode === 'MSK144' && value.mskShorthand ? 250 : 5000)}
      {mode !== 'JTTY' && <label className={labelClass}>{t('system.nativeDecode.depth')}
        <select className={inputClass} aria-label={t('system.nativeDecode.depth')}
          value={value.depth} onChange={e => update({depth:Number(e.target.value) as 1|2|3})}>
          <option value={1}>{t('system.nativeDecode.fast')}</option>
          <option value={2}>{t('system.nativeDecode.normal')}</option>
          <option value={3}>{t('system.nativeDecode.deep')}</option>
        </select>
      </label>}
      {mode !== 'MSK144' && numberInput(t('system.nativeDecode.txAudioHz'), 'txAudioHz', 100, 5500)}
      {mode === 'Q65' && <label className={labelClass}>{t('system.nativeDecode.submode')}
        <select className={inputClass} aria-label={t('system.nativeDecode.submode')}
          value={value.q65Submode} onChange={e => update({q65Submode:e.target.value as NativeDecodePreferences['q65Submode']})}>
          {Q65SubmodeSchema.options.map(sub=><option key={sub} value={sub}>{sub}</option>)}
        </select>
      </label>}
    </div>
    {mode === 'Q65' && <section className="space-y-2 rounded-lg border border-separator p-2">
      <h5 className="text-xs font-semibold">{t('system.nativeDecode.q65SyncTitle')}</h5>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <label className={labelClass}>{t('system.nativeDecode.q65TimeSearch')}
          <select className={inputClass} value={value.q65TimeToleranceSec ?? 'native'}
            onChange={e => update({
              q65TimeToleranceSec: e.target.value === 'native' ? null : Number(e.target.value),
            })}>
            <option value="native">{t('system.nativeDecode.nativeDefault')}</option>
            {[5,15,30,60,120,150].map(seconds =>
              <option key={seconds} value={seconds}>{seconds} s</option>)}
          </select>
        </label>
        <label className={labelClass}>{t('system.nativeDecode.q65SyncScore')}
          <select className={inputClass} value={value.q65SyncScore ?? 'native'}
            onChange={e => update({
              q65SyncScore: e.target.value === 'native' ? null : Number(e.target.value),
            })}>
            <option value="native">{t('system.nativeDecode.nativeDefault')}</option>
            {[0.02,0.05,0.1,0.2,0.4].map(score =>
              <option key={score} value={score}>{score}</option>)}
          </select>
        </label>
        <label className={labelClass}>{t('system.nativeDecode.q65Candidates')}
          <select className={inputClass} value={value.q65MaxCandidates ?? 'native'}
            onChange={e => update({
              q65MaxCandidates: e.target.value === 'native' ? null : Number(e.target.value),
            })}>
            <option value="native">{t('system.nativeDecode.nativeDefault')}</option>
            {[8,16,32,64].map(count =>
              <option key={count} value={count}>{count}</option>)}
          </select>
        </label>
      </div>
      <p className="text-xs text-muted">{t('system.nativeDecode.q65SyncHint')}</p>
    </section>}
    {mode === 'Q65' && <section className="space-y-2 rounded-lg border border-separator p-2">
      <h5 className="text-xs font-semibold">{t('system.nativeDecode.q65ChannelTitle')}</h5>
      <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
      <label className={labelClass}>{t('system.nativeDecode.q65Drift')}
        <select className={inputClass} value={value.q65Channel?.driftBins ?? 0}
          onChange={e=>update({...(Number(e.target.value)>0?{averaging:false}:{}),q65Channel:{...value.q65Channel,driftBins:Number(e.target.value),fading:undefined}})}>
          {[0,1,2,5,10,20,50].map(n=><option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <label className={labelClass}>{t('system.nativeDecode.q65Fading')}
        <select className={inputClass} value={value.q65Channel?.fading?.model ?? 'off'}
          onChange={e=>update({...(e.target.value!=='off'?{averaging:false}:{}),q65Channel:{...value.q65Channel,driftBins:0,
            fading:e.target.value==='off'?undefined:{model:e.target.value as 'gaussian'|'lorentzian',b90Ts:value.q65Channel?.fading?.b90Ts??1}}})}>
          <option value="off">{t('system.nativeDecode.nativeDefault')}</option>
          <option value="gaussian">Gaussian</option><option value="lorentzian">Lorentzian</option>
        </select>
      </label>
      {value.q65Channel?.fading && <NativeNumberInput label="B90 × Ts" min={0.01} max={100} step={0.01} value={value.q65Channel.fading.b90Ts}
        onCommit={n=>update({q65Channel:{...value.q65Channel,fading:{model:value.q65Channel!.fading!.model,b90Ts:n}}})}/>}
      </div>
      <p className="text-xs text-muted">{t('system.nativeDecode.q65ChannelHint')}</p>
    </section>}
    {mode === 'Q65' && <div className="flex flex-wrap gap-5">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={value.averaging}
          onChange={e=>update({averaging:e.target.checked})}/>
        {t('system.nativeDecode.averaging')}
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={value.emeDelay}
          onChange={e=>update({emeDelay:e.target.checked})}/>
        {t('system.nativeDecode.emeDelay')}
      </label>
    </div>}
    {mode === 'Q65' && <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={value.q65TxFirst}
        onChange={e => update({ q65TxFirst: e.target.checked })} />
      {t('system.nativeDecode.q65TxFirst')}
    </label>}
    {mode === 'MSK144' && <section className="space-y-3 rounded-lg border border-separator p-3">
      <h5 className="text-sm font-medium">{t('system.nativeDecode.meteor')}</h5>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={labelClass}>{t('system.nativeDecode.mskPeriod')}
          <select className={inputClass} value={value.mskPeriodSeconds}
            onChange={e => update({ mskPeriodSeconds: Number(e.target.value) as 5 | 10 | 15 | 30 })}>
            {[5, 10, 15, 30].map(seconds => <option key={seconds} value={seconds}>{seconds} s</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={value.mskTxFirst}
            onChange={e => update({ mskTxFirst: e.target.checked })} />
          {t('system.nativeDecode.mskTxFirst')}
        </label>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {([['mskMyCall',t('system.nativeDecode.myCall')],['mskDxCall',t('system.nativeDecode.dxCall')]] as const)
          .map(([key,label])=><label key={key} className={labelClass}>{label}
            <input className={inputClass} aria-label={label} value={value[key]}
              onChange={e=>update({[key]:e.target.value})}/>
          </label>)}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={value.mskAdaptiveEqualizer}
          onChange={e=>update({mskAdaptiveEqualizer:e.target.checked})}/>
        {t('system.nativeDecode.equalizer')}
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={value.mskShorthand}
          onChange={e=>update({mskShorthand:e.target.checked,
            toleranceHz:e.target.checked ? Math.min(value.toleranceHz,250) : value.toleranceHz})}/>
        {t('system.nativeDecode.shorthand')}
      </label>
    </section>}
    {mode === 'MSK144' && (value.mskShorthand || value.mskAdaptiveEqualizer)
      && (!value.mskMyCall || !value.mskDxCall) && <p className="text-xs text-warning" role="status">
      {t('system.nativeDecode.mskRequiresCalls')}
    </p>}
    {mode === 'MSK144' && <p className="min-w-0 break-words text-xs leading-relaxed text-muted">{t('system.nativeDecode.mskTxFixed')}</p>}
    {mode === 'WSPR' && <section className="space-y-2 rounded-lg border border-separator p-2">
      <h5 className="text-xs font-semibold">{t('system.nativeDecode.wsprAdvanced')}</h5>
      <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
      {([['maxCyclesPerBit','wsprCycles',[500,1000,5000,10000,20000,50000,100000]],['maxCandidates','q65Candidates',[50,100,200,500,1000]],['osdDepth','wsprOsd',[-1,0,1,2,3,4,5]],['passes','wsprPasses',[1,2,3]]] as const).map(([key,label,options])=>
        <label className={labelClass} key={key}>{t('system.nativeDecode.'+label)}
          <select className={inputClass} value={value.wsprTuning?.[key]??'native'}
            onChange={e=>update({wsprTuning:{...value.wsprTuning,[key]:e.target.value==='native'?undefined:Number(e.target.value)}})}>
            <option value="native">{t('system.nativeDecode.nativeDefault')}</option>
            {options.map(n=><option key={n} value={n}>{n}</option>)}
          </select>
        </label>)}
      </div>
      <p className="text-xs text-muted">{t('system.nativeDecode.wsprFixed')}</p>
    </section>}
    {mode === 'JTTY' && <section className="space-y-2 rounded-lg border border-separator p-2">
      <h5 className="text-xs font-semibold">{t('system.nativeDecode.jttyAdvanced')}</h5>
      <NativeNumberInput label={t('system.nativeDecode.toleranceHz')} value={value.jttyTuning?.toleranceHz??50} min={1} max={500}
        onCommit={n=>update({jttyTuning:{...value.jttyTuning,toleranceHz:n}})}/>
      {(['rawFirst','sequential','carry'] as const).map(key=><label key={key} className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={value.jttyTuning?.[key]??false}
          onChange={e=>update({jttyTuning:{...value.jttyTuning,[key]:e.target.checked}})}/>
        {t('system.nativeDecode.jtty_'+key)}
      </label>)}
    </section>}
    {mode === 'JTTY' && <p className="text-xs text-muted">
      {t('system.nativeDecode.jttyStream')}
    </p>}
    </fieldset>
    <div className="flex flex-wrap items-center justify-end gap-2">
      <button type="button" className="rounded-lg border border-border px-3 py-1.5 text-xs"
        disabled={busy || loading} onClick={() => void reload()}>
        {t('button.refresh')}
      </button>
      {!unifiedSave && <button type="button" className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
        disabled={!canEdit || busy || loading || revision === null || !modified}
        onClick={() => void save()}>{t('button.save')}</button>}
    </div>
    {loading && <p className="text-xs text-muted" role="status">{t('status.loading')}</p>}
    {!canEdit && <p className="text-xs text-warning" role="status">{t('digitalQuick.readOnly')}</p>}
    {saved && <p className="text-xs text-success" role="status">{t('system.nativeDecode.saved')}</p>}
    {error && <p className="text-xs text-danger" role="alert">{error}</p>}
    <p className="text-xs text-muted">
      {t('system.nativeDecode.saveNotice')}
    </p>
  </section>;
}
