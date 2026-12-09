// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WSMessageType, type TuneToneStatus } from '@tx5dr/contracts';
import { TunerCapabilitySurface } from '../components/TunerCapability';

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  addToast: vi.fn(),
  transmitting: false,
  status: null as TuneToneStatus | null,
}));
vi.mock('@heroui/toast', () => ({ addToast: mocks.addToast }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../../store/authStore', () => ({ useCan: () => true }));
vi.mock('../../store/radioStore', () => ({
  useCapabilityDescriptor: () => undefined,
  useCapabilityState: () => undefined,
  useConnection: () => ({ state: { isConnected: true, radioService: { wsClientInstance: { send: mocks.send } } } }),
  useCurrentOperatorId: () => ({ currentOperatorId: 'op1' }),
  usePTTState: () => ({ pttStatus: { isTransmitting: mocks.transmitting }, tuneToneStatus: mocks.status }),
}));

const idle: TuneToneStatus = { active: false, toneHz: null, startedAt: null, maxDurationMs: 15000 };

beforeEach(() => {
  mocks.send.mockReset();
  mocks.addToast.mockReset();
  mocks.transmitting = false;
  mocks.status = idle;
});
afterEach(cleanup);

describe('tuner surface', () => {
  it('retries stop rather than starting another tone when release is unconfirmed', () => {
    mocks.transmitting = true;
    mocks.status = { ...idle, releasePending: true, error: 'PTT release unconfirmed', errorStage: 'stop' };
    render(<TunerCapabilitySurface />);
    expect(screen.getByText('radio:tuner.releasePendingHint')).toBeTruthy();
    expect(mocks.addToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'radio:tuner.toneStopFailed' }));
    fireEvent.click(screen.getByRole('button', { name: /radio:tuner\.retryStop/ }));
    expect(mocks.send).toHaveBeenCalledWith(WSMessageType.STOP_TUNE_TONE, {});
  });
  it('still prevents a new tune while a different transmission is active', () => {
    mocks.transmitting = true;
    render(<TunerCapabilitySurface />);
    fireEvent.click(screen.getByRole('button', { name: /radio:tuner\.startToneTune/ }));
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
