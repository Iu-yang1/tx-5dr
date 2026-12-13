import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@heroui/react';
import { LabeledInput, StatusChip } from '../common/ForkFormFields';
import { useTranslation } from 'react-i18next';
import { api, getBandFromFrequency } from '@tx5dr/core';
import { setRadioFrequencyWithIntent } from '../../utils/radioFrequencyIntent';
import { useAbility, useCan } from '../../store/authStore';
import { canExecuteRadioFrequency, canWriteRadioFrequency } from '../../utils/radioControl';
import type { CWContestSnapshot, N1MMEntryFields, N1MMEntryState, N1MMEntryAction } from '@tx5dr/contracts';
import { useCWKeyer } from '../../hooks/useCWKeyer';
import { useOperators, useCurrentOperatorId, useRadioConnectionState } from '../../store/radioStore';
import { useCWQSODraft, setCWQSOHisCallsign } from '../../store/cwQsoDraftStore';
import { cqwwMessages } from './contestMessages';
import { ContestCheckPanel } from './ContestCheckPanel';
import { useCWContestProfile, updateCWContestProfile } from '../../store/cwContestProfileStore';

export function CQWWWorkbench() {
  const { t } = useTranslation('radio');
  const { operators } = useOperators();
  const { currentOperatorId } = useCurrentOperatorId();
  const connectionState = useRadioConnectionState();
  const { radioConnected } = connectionState;
  const ability=useAbility();const canSetFrequency=useCan('execute','RadioFrequency');
  const { hisCallsign } = useCWQSODraft();
  const { cwKeyerStatus, isCWMode, sendText, stopMessage } = useCWKeyer();
  const operator = operators.find(op => op.id === currentOperatorId)?.context?.myCall ?? '';
  const { stationCall, sentZone, run } = useCWContestProfile();
  const [snapshot, setSnapshot] = useState<CWContestSnapshot>();
  const [entry,setEntry] = useState<N1MMEntryState>();
  const { receivedZone: zone } = useCWContestProfile();
  const [confirmRebuild, setConfirmRebuild] = useState(false);
  const [spotFilter,setSpotFilter] = useState<'all'|'mult'|'new'>('all');
  const [entryError,setEntryError] = useState('');
  const [nativeMacros,setNativeMacros] = useState(false);
  const [actionBusy,setActionBusy] = useState(false);
  const editing=useRef(false);
  const editTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const tail=useRef(Promise.resolve());
  const wanted=useRef<N1MMEntryFields>({call:hisCallsign,zone});
  const sequence=useRef(0);
  const revisionFloor=useRef(0);
  const applyEntry=(fields:N1MMEntryFields)=>{
    wanted.current=fields;setCWQSOHisCallsign(fields.call);updateCWContestProfile({receivedZone:fields.zone});
  };
  const requestEntry=(fields:N1MMEntryFields)=>{
    applyEntry(fields);
    if(!entry?.online)return;
    editing.current=true;const seq=++sequence.current;
    if(editTimer.current)clearTimeout(editTimer.current);
    editTimer.current=setTimeout(()=>{
      tail.current=tail.current.catch(()=>undefined).then(async()=>{
        if(seq!==sequence.current)return;
        try{const state=await api.updateN1MMEntry(fields);if(seq===sequence.current){revisionFloor.current=Math.max(revisionFloor.current,state.revision);setEntry(state);setEntryError('');}}
        catch(error){if(seq===sequence.current)setEntryError(String(error));}
        finally{if(seq===sequence.current)editing.current=false;}
      });
    },120);
  };
  useEffect(()=>{
    let disposed=false;let timer:ReturnType<typeof setTimeout>;
    const poll=async()=>{
      try{const state=await api.getN1MMEntry();if(!disposed){
        // A GET begun before a PUT may complete after it. Do not overwrite a newer draft.
        if(state.revision<revisionFloor.current && state.online)return;
        revisionFloor.current=state.revision;setEntry(state);
        if(state.online&&!state.pending&&!editing.current){applyEntry(state.fields);}
      }}
      catch{if(!disposed)setEntry(undefined);}
      finally{if(!disposed)timer=setTimeout(()=>{void poll();},250);}
    };
    void poll();return()=>{disposed=true;clearTimeout(timer);if(editTimer.current)clearTimeout(editTimer.current);sequence.current++;};
  },[]);
  // The existing decoder and ordinary CW log card write the same draft store.
  // Project only locally originated changes; applying remote readback updates wanted first.
  useEffect(()=>{if(hisCallsign!==wanted.current.call || zone!==wanted.current.zone)requestEntry({call:hisCallsign.toUpperCase().replace(/[^A-Z0-9/]/g,'').slice(0,20),zone});},[hisCallsign,zone]);
  const action = async (name:N1MMEntryAction)=>{
    if(actionBusy||!entry?.online||!entry.actions?.includes(name))return;
    if(editTimer.current)clearTimeout(editTimer.current);
    sequence.current++;editing.current=true;setActionBusy(true);
    try{await tail.current.catch(()=>undefined);const state=await api.updateN1MMEntry({...wanted.current,action:name});revisionFloor.current=Math.max(revisionFloor.current,state.revision);setEntry(state);setEntryError('');}
    catch(error){setEntryError(String(error));}
    finally{editing.current=false;setActionBusy(false);}
  };
  const rebuildMirror = async () => {
    try {
      const next = await api.resetN1MMContestMirror();
      setSnapshot(next);setConfirmRebuild(false);
      setEntryError('N1MM: Tools → Rebroadcast all Contest QSOs to other Apps');
    } catch (error) { setEntryError(String(error)); }
  };
  const qsy=async(frequency:number)=>{
    if(!canWriteRadioFrequency(canSetFrequency,connectionState.coreCapabilities)||!canExecuteRadioFrequency(ability,frequency))return;
    try{const result=await setRadioFrequencyWithIntent({frequency,mode:'CW',band:getBandFromFrequency(frequency),description:(frequency/1e6).toFixed(6)+' MHz'});if(!result.success)throw new Error('QSY rejected');setEntryError('');}
    catch(error){setEntryError(String(error));}
  };
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const next = await api.getCWContestSnapshot(undefined,hisCallsign);
        if (!disposed) { setSnapshot(next); setUnavailable(false); }
      } catch {
        if (!disposed) setUnavailable(true);
      } finally {
        if (!disposed) timer = setTimeout(() => { void poll(); }, 1500);
      }
    };
    void poll();
    return () => { disposed = true; clearTimeout(timer); };
  }, [hisCallsign]);
  const messages = cqwwMessages({ stationCall, hisCall: hisCallsign, sentZone, run });
  const busy = Boolean(cwKeyerStatus?.active);
  const canSend = Boolean(operator && radioConnected && isCWMode && !busy && cwKeyerStatus?.backendAvailable !== false);
  const radio = snapshot?.radio;
  const fresh = !unavailable && radio && Date.now() - radio.receivedAt < 30000;
  const filtered = snapshot?.contacts.filter(q => !stationCall || q.stationCall === stationCall.trim().toUpperCase()) ?? [];
  const workedBands = snapshot?.workedBands ?? [];
  const nativeActionEnabled=(name:N1MMEntryAction)=>Boolean(entry?.online&&entry.actions?.includes(name)&&!entry.pending?.action&&!actionBusy);
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-auto p-1" aria-label="CQ WW CW Workbench">
      <div className="flex flex-wrap items-center gap-1 text-xs">
        <StatusChip size="sm" variant="secondary" color={fresh ? 'success' : 'default'}>N1MM {fresh ? 'RX' : '—'}</StatusChip>
        <StatusChip size="sm" variant="secondary" color={snapshot?.cat?.clients ? 'success' : 'default'}>CAT {snapshot?.cat?.clients ?? 0}</StatusChip>
        <StatusChip size="sm" variant="secondary" color={snapshot?.winkey?.opened?'success':'default'}>WK {snapshot?.winkey?.busy?'TX':snapshot?.winkey?.opened?'ON':'—'}</StatusChip>
        <StatusChip size="sm" variant="secondary" color={entry?.online?'success':'default'}>ENTRY {entry?.online?'ON':'—'}</StatusChip>
        <span className="font-mono">OP: {operator || '—'}</span>
        {radio && <span className="font-mono">{radio.operator || '—'} · {(radio.frequencyHz / 1e6).toFixed(5)} MHz · {radio.running ? 'RUN' : 'S&P'}</span>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <LabeledInput size="sm" label={t('cw.contest.stationCall')} value={stationCall} onValueChange={value => updateCWContestProfile({ stationCall: value.toUpperCase() })} />
        <LabeledInput size="sm" label={t('cw.contest.sentZone')} value={sentZone} onValueChange={value => updateCWContestProfile({ sentZone: value })} />
        <LabeledInput size="sm" label={t('cw.contest.hisCall')} value={hisCallsign} onValueChange={call=>requestEntry({call:call.toUpperCase().replace(/[^A-Z0-9/]/g,'').slice(0,20),zone})} />
        <LabeledInput size="sm" label={t('cw.contest.receivedZone')} value={zone} onValueChange={value=>requestEntry({call:hisCallsign,zone:value.replace(/\D/g,'').slice(0,2)})} />
        <div className="flex items-center gap-1">
          <Button size="sm" variant={run ? 'primary' : 'secondary'} onPress={() => updateCWContestProfile({ run: true })}>RUN</Button>
          <Button size="sm" variant={!run ? 'primary' : 'secondary'} onPress={() => updateCWContestProfile({ run: false })}>S&amp;P</Button>
        </div>
      </div>
      {fresh && snapshot?.lookup && Date.now() - snapshot.lookup.receivedAt < 30000 && <Button size="sm" variant="secondary" onPress={() => requestEntry({call:snapshot.lookup!.call,zone:snapshot.lookup!.zone.replace(/\D/g,'').slice(0,2)})}>{t('cw.contest.useLookup')}: {snapshot.lookup.call}</Button>}
      <div className="flex gap-1 text-xs"><Button size="sm" variant={!nativeMacros?'primary':'secondary'} onPress={()=>setNativeMacros(false)}>TX-5DR</Button><Button size="sm" variant={nativeMacros?'primary':'secondary'} onPress={()=>setNativeMacros(true)}>N1MM</Button></div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
        {messages.map(message => <Button key={message.key} size="sm" variant="secondary" className="h-auto min-h-8 min-w-0 justify-start whitespace-normal py-1 text-left text-xs"
          isDisabled={nativeMacros?!nativeActionEnabled(message.key as N1MMEntryAction):!canSend||!message.text}
          onPress={() => nativeMacros?void action(message.key as N1MMEntryAction):sendText(message.text,operator)}>
          <span className="shrink-0 font-semibold">{message.key}</span><span className="min-w-0 break-all">{nativeMacros?'N1MM':message.text || '—'}</span>
        </Button>)}
        <Button size="sm" variant="danger-soft" onPress={()=>{stopMessage();if(nativeActionEnabled('STOP'))void action('STOP');}}>STOP</Button>
      </div>
      <div className="flex flex-wrap gap-1">{(['LOG','WIPE','MARK','STORE','SPOT','RUN','S&P'] as const).map(name=><Button key={name} size="sm" variant={name==='LOG'?'primary':'secondary'} isDisabled={!nativeActionEnabled(name)} onPress={()=>void action(name)}>{name}</Button>)}</div>
      <div className="flex flex-wrap gap-1">{(['ENTER','INSERT','ALT_ENTER','SPACE','TAB','YANK'] as const).map(name=><Button key={name} size="sm" variant="secondary" isDisabled={!nativeActionEnabled(name)} onPress={()=>void action(name)}>{name==='ENTER'?'ESM Enter':name}</Button>)}</div>
      <ContestCheckPanel query={hisCallsign} zone={zone} logCalls={snapshot?.logCandidates??[]} spotCalls={snapshot?.spots?.map(s=>s.call)??[]} onSelect={call=>requestEntry({call,zone:''})} />
      {(entryError||entry?.error||snapshot?.winkey?.error)&&<p className="text-xs text-warning">{entryError||entry?.error||snapshot?.winkey?.error}</p>}
      <p className="text-xs text-default-500">{t('cw.contest.logAuthority')}</p>
      {snapshot?.score&&<div className="rounded-md bg-content2 p-2 text-xs"><strong>{t('cw.contest.score')}: {snapshot.score.score.toLocaleString()}</strong> <span className="text-default-500">{snapshot.score.timestamp}</span><div className="flex flex-wrap gap-2">{snapshot.score.breakdown.filter(x=>x.mode==='CW'||x.mode==='ALL').map((x,i)=><span key={i}>{x.band} {x.type||x.kind}: {x.value}</span>)}</div></div>}
      {snapshot?.rate&&<div className="text-xs font-mono">Observed rate: {snapshot.rate.last10*6}/h (10m) · {snapshot.rate.last60}/h (60m)</div>}
      <div className="flex flex-wrap gap-2 text-xs">{snapshot?.observedBands?.map(b=><span key={b.band}>{b.band}: Q {b.qsos} / Z {b.zones} / DX {b.countries}</span>)}</div>
      <div className="flex items-center gap-1 text-xs"><strong className="flex-1">Bandmap / RBN</strong>{(['all','mult','new'] as const).map(value=><Button key={value} size="sm" variant={spotFilter===value?'primary':'secondary'} onPress={()=>setSpotFilter(value)}>{value.toUpperCase()}</Button>)}</div>
      <div className="max-h-48 overflow-auto">{snapshot?.spots?.filter(s=>spotFilter==='all'||(spotFilter==='mult'?s.status.includes('mult'):s.status==='new qso')).map(s=><div key={s.call+':'+s.frequencyHz} title={s.comment+' / '+s.spotter} className="grid w-full grid-cols-4 gap-1 border-b border-default-100 py-1 text-left text-xs font-mono"><button type="button" onClick={()=>void qsy(s.frequencyHz)}>{(s.frequencyHz/1000).toFixed(2)}</button><button type="button" onClick={()=>requestEntry({call:s.call,zone:''})}>{s.call}</button><span className={s.status.includes('mult')?'text-success':s.status==='dupe'?'text-default-400':''}>{s.status}</span><span className="truncate">{s.spotter}</span></div>)}</div>
      <div className="flex items-center justify-between text-xs">
        <span>{t('cw.contest.observed')}: {snapshot?.observedContacts ?? 0}</span>
        <Button size="sm" variant="secondary" onPress={()=>setConfirmRebuild(v=>!v)}>Rebuild</Button>
        {workedBands.length>0&&<StatusChip size="sm" variant="secondary" className="text-warning">{t('cw.contest.workedCandidate')}: {workedBands.join(', ')}</StatusChip>}
      </div>
      {confirmRebuild && <div className="rounded-md bg-content2 p-2 text-xs"><p>Clear TX-5DR mirror only, then use N1MM Tools → Rebroadcast all Contest QSOs to other Apps. N1MM log is unchanged.</p><Button size="sm" className="text-warning" onPress={()=>void rebuildMirror()}>Reset mirror</Button><Button size="sm" variant="tertiary" onPress={()=>setConfirmRebuild(false)}>Cancel</Button></div>}
      {snapshot?.application && <p className="text-xs text-default-500">{snapshot.application.database} · {snapshot.application.contest} #{snapshot.application.contestNr}</p>}
      {snapshot?.mirrorResetAt && <p className="text-xs text-default-500">Mirror rebuilt from UDP since {new Date(snapshot.mirrorResetAt).toISOString()} (not a verified full copy)</p>}
      {(!snapshot?.listening || unavailable || !fresh) && <p className="text-xs text-warning">{t('cw.contest.mirrorUnavailable')}{snapshot?.error ? ': ' + snapshot.error : ''}</p>}
      <div className="min-h-0 overflow-auto">
        {filtered.map(q => <div key={q.stationCall + ':' + q.contestNr + ':' + q.id} className="grid grid-cols-4 gap-1 border-b border-default-100 py-1 text-xs font-mono">
          <span>{q.timestamp.split(' ')[1]?.slice(0, 5) ?? q.timestamp}</span><span>{q.call}</span><span>{q.band}</span><span>{q.zoneReceived}</span>
        </div>)}
      </div>
    </div>
  );
}
