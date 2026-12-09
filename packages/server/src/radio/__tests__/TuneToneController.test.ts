import { describe, expect, it, vi } from 'vitest';
import { TuneToneController } from '../TuneToneController.js';
import { PhysicalTxCoordinator } from '../../transmission/PhysicalTxCoordinator.js';
import type { PlayAudioOptions } from '../../audio/AudioStreamManager.js';
import type { TuneToneStatus } from '@tx5dr/contracts';

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createController(options: { busy?: boolean; connected?: boolean } = {}) {
  const playback = deferred<void>();
  const statuses: TuneToneStatus[] = [];
  const radioManager = {
    isConnected: vi.fn(() => options.connected ?? true),
    setPTT: vi.fn().mockResolvedValue(undefined),
  };
  const audioStreamManager = {
    isPlaying: vi.fn(() => true),
    playAudio: vi.fn((_audio: Float32Array, _rate: number, options?: PlayAudioOptions) => {
      options?.onPlaybackStarted?.();
      return playback.promise;
    }),
    stopCurrentPlayback: vi.fn(async () => {
      playback.reject(new Error('playback interrupted'));
      await playback.promise.catch(() => undefined);
      return 0;
    }),
  };
  const physicalTxCoordinator = new PhysicalTxCoordinator({
    isRadioConnected: radioManager.isConnected,
    setPTT: radioManager.setPTT,
    playAudio: audioStreamManager.playAudio,
    stopCurrentPlayback: audioStreamManager.stopCurrentPlayback,
    isAudioPlaying: audioStreamManager.isPlaying,
    sleep: async () => undefined,
  });
  const controller = new TuneToneController({
    radioManager: radioManager as never,
    physicalTxCoordinator,
    isTransmitBusy: () => options.busy ?? false,
    getOperatorToneHz: () => 1234,
    emitStatus: (status) => statuses.push(status),
  });

  return { controller, radioManager, audioStreamManager, physicalTxCoordinator, statuses, playback };
}

describe('TuneToneController', () => {
  it('starts PTT, plays a generated tone, and emits active status', async () => {
    const { controller, radioManager, audioStreamManager, statuses } = createController();

    await controller.start({ operatorId: 'op1' });

    expect(radioManager.setPTT).toHaveBeenCalledWith(true);
    await vi.waitFor(() => {
      expect(audioStreamManager.playAudio).toHaveBeenCalledWith(
        expect.any(Float32Array),
        12000,
        expect.objectContaining({ injectIntoMonitor: true, playbackKind: 'tune-tone' }),
      );
    });
    expect(statuses[0]).toMatchObject({ active: true, toneHz: 1234 });
  });

  it('generates the tone at full scale so shared volume gain matches FT8 drive', async () => {
    const { controller, audioStreamManager } = createController();

    await controller.start({ toneHz: 1500 });
    await vi.waitFor(() => {
      expect(audioStreamManager.playAudio).toHaveBeenCalled();
    });

    const [audio, sampleRate] = audioStreamManager.playAudio.mock.calls[0] as unknown as [Float32Array, number];
    expect(sampleRate).toBe(12000);

    let peak = 0;
    let sumSquares = 0;
    for (const sample of audio) {
      peak = Math.max(peak, Math.abs(sample));
      sumSquares += sample * sample;
    }
    // WSJT-X encodes FT8 at full scale (peak 1.0, RMS ~0.707). A lower tone
    // source amplitude would sit ~9 dB below the same user volume gain.
    expect(peak).toBeCloseTo(1, 6);
    const rms = Math.sqrt(sumSquares / audio.length);
    // The 20 ms fades trim a few ten-thousandths off the ideal 0.7071; the
    // lower bound still rejects the previous 0.35-peak (~0.247 RMS) source.
    expect(rms).toBeCloseTo(Math.SQRT1_2, 2);
    expect(rms).toBeGreaterThan(0.7);
  });

  it('stops playback and releases PTT idempotently', async () => {
    const { controller, radioManager, audioStreamManager, statuses } = createController();

    await controller.start({ toneHz: 1600 });
    await controller.stop('manual');
    await controller.stop('manual');

    expect(audioStreamManager.stopCurrentPlayback).toHaveBeenCalledWith({ kind: 'tune-tone' });
    expect(radioManager.setPTT).toHaveBeenCalledWith(false);
    expect(statuses[statuses.length - 1]).toMatchObject({ active: false, toneHz: null });
    expect(statuses[statuses.length - 1].error).toBeUndefined();
  });

  it('waits for interrupted playback cleanup before releasing PTT without reporting an error', async () => {
    const { controller, radioManager, audioStreamManager, physicalTxCoordinator, statuses, playback } = createController();
    const cleanup = deferred<void>();
    audioStreamManager.stopCurrentPlayback.mockImplementation(async () => {
      playback.reject(new Error('playback interrupted'));
      await playback.promise.catch(() => undefined);
      await cleanup.promise;
      return 0;
    });

    await controller.start();
    await vi.waitFor(() => expect(physicalTxCoordinator.getSnapshot().phase).toBe('active'));
    const stopping = controller.stop('manual');
    await vi.waitFor(() => expect(audioStreamManager.stopCurrentPlayback).toHaveBeenCalled());
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(radioManager.setPTT).not.toHaveBeenCalledWith(false);

    cleanup.resolve();
    await stopping;
    expect(radioManager.setPTT).toHaveBeenCalledWith(false);
    expect(statuses.at(-1)).toMatchObject({ active: false });
    expect(statuses.at(-1)?.error).toBeUndefined();
  });

  it('reports an unexpected playback failure that occurs during stop', async () => {
    const { controller, audioStreamManager, physicalTxCoordinator, statuses, playback } = createController();
    audioStreamManager.stopCurrentPlayback.mockImplementation(async () => {
      playback.reject(new Error('audio device failed'));
      await playback.promise.catch(() => undefined);
      return 0;
    });

    await controller.start();
    await vi.waitFor(() => expect(physicalTxCoordinator.getSnapshot().phase).toBe('active'));
    await controller.stop('manual');

    expect(statuses.at(-1)).toMatchObject({ active: false, error: 'audio device failed' });
  });

  it('reports a playback cleanup failure during stop', async () => {
    const { controller, audioStreamManager, physicalTxCoordinator, statuses, playback } = createController();
    audioStreamManager.stopCurrentPlayback.mockImplementation(async () => {
      playback.reject(new Error('playback interrupted'));
      await playback.promise.catch(() => undefined);
      throw new Error('audio cleanup failed');
    });

    await controller.start();
    await vi.waitFor(() => expect(physicalTxCoordinator.getSnapshot().phase).toBe('active'));
    await controller.stop('manual');

    expect(statuses.at(-1)).toMatchObject({ active: false, error: 'audio cleanup failed' });
  });

  it('keeps an uncertain PTT release retryable and visible', async () => {
    const { controller, radioManager, statuses } = createController();

    await controller.start({ toneHz: 1600 });
    radioManager.setPTT.mockRejectedValueOnce(new Error('USB write failed'));
    await controller.stop('manual');

    expect(statuses[statuses.length - 1]).toMatchObject({
      active: false,
      error: 'PTT release unconfirmed',
      errorStage: 'stop',
      releasePending: true,
    });

    await controller.stop('manual retry');
    expect(radioManager.setPTT).toHaveBeenLastCalledWith(false);
    expect(statuses[statuses.length - 1]).toMatchObject({ active: false, toneHz: null });
    expect(statuses[statuses.length - 1].error).toBeUndefined();
  });

  it('keeps an unconfirmed PTT release retryable after natural tone completion', async () => {
    const { controller, radioManager, physicalTxCoordinator, statuses, playback } = createController();

    await controller.start({ toneHz: 1600 });
    await vi.waitFor(() => expect(physicalTxCoordinator.getSnapshot().phase).toBe('active'));
    radioManager.setPTT.mockRejectedValueOnce(new Error('USB write failed'));
    playback.resolve();

    await vi.waitFor(() => {
      expect(statuses.at(-1)).toMatchObject({
        active: false, error: 'PTT release unconfirmed', errorStage: 'stop', releasePending: true,
      });
    });
    expect(physicalTxCoordinator.getSnapshot().phase).toBe('unknown');
    expect(controller.getStatus().releasePending).toBe(true);

    await controller.stop('manual retry');
    expect(radioManager.setPTT).toHaveBeenLastCalledWith(false);
    expect(physicalTxCoordinator.getSnapshot().phase).toBe('idle');
    expect(statuses.at(-1)?.releasePending).toBeUndefined();
    expect(statuses.at(-1)?.error).toBeUndefined();
  });

  it('releases PTT if tune tone playback is interrupted externally', async () => {
    const { controller, radioManager, statuses, playback } = createController();

    await controller.start({ toneHz: 1600 });
    playback.reject(new Error('playback interrupted'));

    await vi.waitFor(() => {
      expect(radioManager.setPTT).toHaveBeenCalledWith(false);
      expect(statuses.at(-1)).toMatchObject({
        active: false, toneHz: null, error: 'playback interrupted', errorStage: 'run',
      });
    });
  });

  it('rejects start while another transmitter is active', async () => {
    const { controller, radioManager, audioStreamManager } = createController({ busy: true });

    await expect(controller.start()).rejects.toThrow('transmitter is busy');

    expect(radioManager.setPTT).not.toHaveBeenCalled();
    expect(audioStreamManager.playAudio).not.toHaveBeenCalled();
  });
});
