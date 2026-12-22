// @vitest-environment jsdom
import { createRef } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '@tx5dr/core';
import { DEFAULT_NATIVE_DECODE_PREFERENCES, NATIVE_DIGITAL_MODES } from '@tx5dr/contracts';
import { DecodeSettings } from '../DecodeSettings';
import { SettingsDraftProvider, type SettingsDraftScope } from '../settingsDraft';

vi.mock('../../../store/authStore', () => ({ useCan: () => true }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('keeps the fork FT8 receiver choices and persists each supported configuration from legacy settings', async () => {
  vi.spyOn(api, 'getFT8Settings').mockResolvedValue({ success: true, data: {} });
  vi.spyOn(api, 'getDecodeWindowSettings').mockResolvedValue({
    success: true, data: { settings: { decodeDepth: 2 }, resolved: {} },
  });
  vi.spyOn(api, 'getNativeDecodePreferences').mockResolvedValue({
    revision: 1, preferences: Object.fromEntries(NATIVE_DIGITAL_MODES.map(mode => [
      mode, { ...DEFAULT_NATIVE_DECODE_PREFERENCES },
    ])),
  } as Awaited<ReturnType<typeof api.getNativeDecodePreferences>>);
  const save = vi.spyOn(api, 'updateDecodeWindowSettings').mockResolvedValue({
    success: true, message: '', data: { settings: {}, resolved: {} },
  });
  const scope = createRef<SettingsDraftScope>();
  await act(async () => {
    render(<SettingsDraftProvider scopeRef={scope}><DecodeSettings /></SettingsDraftProvider>);
  });

  const backend = screen.getByRole('option', { name: 'MFSK Core' }).closest('select')!;
  const readProfile = () => document.querySelector<HTMLOptionElement>('select option[value="wsjtx"]')?.closest('select');
  expect(Array.from(backend.options, option => option.value)).toEqual(['mfsk-native', 'ft8rs']);
  expect(backend.value).toBe('mfsk-native');
  expect(readProfile()).toBeUndefined();
  expect(scope.current?.hasChanges).toBe(false);

  fireEvent.change(backend, { target: { value: 'ft8rs' } });
  const profile = readProfile()!;
  expect(Array.from(profile.options, option => option.value)).toEqual(['hybrid', 'wsjtx']);
  expect(profile.value).toBe('hybrid');
  await act(() => scope.current!.saveAll());
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({
    ft8Decoder: { backend: 'ft8rs', profile: 'hybrid' }, decodeDepth: 2,
  }));

  fireEvent.change(profile, { target: { value: 'wsjtx' } });
  await act(() => scope.current!.saveAll());
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({
    ft8Decoder: { backend: 'ft8rs', profile: 'wsjtx' }, decodeDepth: 2,
  }));

  fireEvent.change(backend, { target: { value: 'mfsk-native' } });
  await act(() => scope.current!.saveAll());
  expect(readProfile()).toBeUndefined();
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({
    ft8Decoder: { backend: 'mfsk-native' }, decodeDepth: 2,
  }));
  expect(save).toHaveBeenCalledTimes(3);
});
