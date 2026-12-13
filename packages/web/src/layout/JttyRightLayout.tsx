import React, { useCallback, useState } from 'react';
import type { QSORecord } from '@tx5dr/contracts';
import { useTranslation } from 'react-i18next';
import { Button, Popover } from '@heroui/react';
import { useAuth } from '../store/authStore';
import { AuthLoginForm } from '../components/auth/AuthLoginForm';
import { HEADER_CHIP_CLASS } from '../components/common/headerButton';
import { OPEN_ACCOUNT_SECURITY_MODAL_EVENT } from '../components/app/GlobalModalHost';
import { TxFaultPanel } from '../components/radio/control/TxFaultPanel';
import { RadioControl } from '../components/radio/control/RadioControl';
import { JttyQSOLogCard } from '../components/jtty/JttyQSOLogCard';
import { ModeRecentQSOList } from '../components/keyboard-mode/ModeRecentQSOList';
import { ThemeToggle } from '../components/common/ThemeToggle';
import { ClientNotificationButton } from '../components/common/ClientNotificationButton';
import { ServerHealthButton } from '../components/system/ServerHealthButton';
import { SettingsButton } from '../components/common/SettingsButton';
import { useCurrentOperatorId, useOperators } from '../store/radioStore';
import { openLogbookWindow } from '../utils/windowManager';

export const JttyRightLayout: React.FC = () => {
  const { t } = useTranslation(['radio', 'common', 'auth']);
  const { state: authState, logout } = useAuth();
  const [loginOpen, setLoginOpen] = useState(false);
  const { currentOperatorId } = useCurrentOperatorId();
  const { operators } = useOperators();
  const activeOperatorId = currentOperatorId || operators[0]?.id || null;
  const identity = authState.role && (authState.jwt || !authState.authEnabled);
  const roleLabel = authState.role ? t(`common:role.${authState.role}`) : t('common:auth.user');
  const [editingQSO, setEditingQSO] = useState<QSORecord | null>(null);
  const [lastUpdatedQSO, setLastUpdatedQSO] = useState<QSORecord | null>(null);
  const [lastDeletedId, setLastDeletedId] = useState<string | null>(null);
  const handleEditComplete = useCallback((record: QSORecord) => {
    setLastUpdatedQSO(record);
    setEditingQSO(null);
  }, []);
  const handleDeleteComplete = useCallback((id: string) => {
    setLastDeletedId(id);
    setEditingQSO(null);
  }, []);

  return <div className="flex h-full min-h-0 flex-col overflow-hidden">
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 px-2 py-1 md:px-3 md:py-2" data-tauri-drag-region="deep">
      <span className="min-w-0 truncate text-sm font-semibold">{t('jtty.workbench.qsoTitle')}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-1" data-tauri-drag-region="false">
        {identity ? <Popover>
          <Button size="sm" variant="tertiary" className={`${HEADER_CHIP_CLASS} text-muted`}>{authState.label || roleLabel}</Button>
          <Popover.Content placement="bottom end">
            <Popover.Dialog aria-label={roleLabel} className="flex flex-col gap-2 p-3">
              <span className="text-xs text-muted">{roleLabel}</span>
              {authState.authEnabled && authState.jwt && <>
                <Button size="sm" variant="tertiary" onPress={() => window.dispatchEvent(new Event(OPEN_ACCOUNT_SECURITY_MODAL_EVENT))}>{t('auth:accountSecurity.trigger')}</Button>
                <Button size="sm" variant="danger-soft" onPress={logout}>{t('common:auth.logout')}</Button>
              </>}
            </Popover.Dialog>
          </Popover.Content>
        </Popover> : authState.authEnabled && authState.isPublicViewer && <Popover isOpen={loginOpen} onOpenChange={setLoginOpen}>
          <Button size="sm" variant="tertiary" className={HEADER_CHIP_CLASS}>{t('common:auth.login')}</Button>
          <Popover.Content placement="bottom end" className="w-80 max-w-[90vw]">
            <Popover.Dialog aria-label={t('common:auth.login')} className="p-3">
              <AuthLoginForm compact autoFocus onSuccess={() => setLoginOpen(false)} />
            </Popover.Dialog>
          </Popover.Content>
        </Popover>}
        <Button variant="tertiary" size="sm" className={HEADER_CHIP_CLASS} isDisabled={!activeOperatorId}
          onPress={() => activeOperatorId && openLogbookWindow({ operatorId: activeOperatorId })}>
          {t('jtty.workbench.logbook')}
        </Button>
        <ServerHealthButton />
        <ClientNotificationButton />
        <ThemeToggle variant="dropdown" size="sm" />
        <SettingsButton />
      </div>
    </div>
    <div className="flex flex-1 min-h-0 flex-col gap-2 overflow-y-auto px-2 pb-2 md:px-5">
      <div className="flex-1 min-h-[9rem]">
        <ModeRecentQSOList
          i18nPrefix="jtty.recentQSO" excludeModes="" includeModes="JTTY"
          selectedQSOId={editingQSO?.id ?? null}
          onSelectQSO={setEditingQSO}
          onDeselectQSO={() => setEditingQSO(null)}
          lastUpdatedQSO={lastUpdatedQSO} lastDeletedId={lastDeletedId}
        />
      </div>
      <div className="shrink-0">
        <JttyQSOLogCard editingQSO={editingQSO}
          onEditComplete={handleEditComplete}
          onDeleteComplete={handleDeleteComplete}
          onCancelEdit={() => setEditingQSO(null)} />
      </div>
    </div>
    <div className="shrink-0 px-2 pb-2 md:px-5 md:pb-5">
      <TxFaultPanel className="mb-2" />
      <RadioControl onOpenRadioSettings={() => window.dispatchEvent(new Event('openProfileModal'))} />
    </div>
  </div>;
};
