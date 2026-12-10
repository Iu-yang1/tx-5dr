/**
 * One-shot isolated MFSK transmitter encoder.
 * A healthy worker returns PCM; it has no radio, audio output, PTT or logbook.
 */
import { MfskCodecSimulationRequestSchema } from '@tx5dr/contracts';
import { MfskMultimodeRuntime } from './MfskMultimodeRuntime.js';

// Keep the worker alive until the parent has received the complete reply and
// disconnects. A successful send callback alone does not acknowledge receipt.
const timeout = setTimeout(() => process.exit(124), 90_000);
process.once('disconnect', () => clearTimeout(timeout));

process.once('message', (raw: unknown) => {
  let reply: { type: 'waveform'; data: Buffer; sampleRate: number; canonicalText: string }
    | { type: 'error'; message: string };
  try {
    const input = MfskCodecSimulationRequestSchema.parse(raw);
    const runtime = new MfskMultimodeRuntime();
    const tx = runtime.encodeVirtual({
      mode: input.mode,
      ...(input.mode === 'Q65' ? { q65Submode: input.q65Submode ?? 'Q65-60B' } : {}),
      audioFrequencyHz: input.audioFrequencyHz,
    }, input.text, input.mskPeriodSeconds ?? 5);
    const bytes = Buffer.from(tx.pcm.buffer, tx.pcm.byteOffset, tx.pcm.byteLength);
    reply = { type: 'waveform', data: bytes, sampleRate: tx.sampleRate, canonicalText: tx.canonicalText };
  } catch (error) {
    reply = { type: 'error', message: error instanceof Error ? error.message : String(error) };
  }

  if (!process.send || !process.connected) {
    clearTimeout(timeout);
    process.exitCode = 1;
    return;
  }
  process.send(reply, (error: Error | null) => {
    if (!error) return;
    process.stderr.write('Native TX IPC send failed: ' + error.message + '\n');
    process.exitCode = 1;
    clearTimeout(timeout);
    if (process.connected) process.disconnect?.();
  });
});
