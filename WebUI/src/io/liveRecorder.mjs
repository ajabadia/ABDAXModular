/** Grabador estereo en memoria: bloques Float32 [L,R] -> WAV, con tope de duracion. */
import { encodeWav } from './wavCodec.mjs';

export const LIVE_RECORDER_MAX_SECONDS = 600;
const EMPTY = new Float32Array(0);

export function createLiveRecorder({ sampleRate = 48000, bitDepth = 16, maxSeconds = LIVE_RECORDER_MAX_SECONDS } = {}) {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw new Error('liveRecorder: invalid sampleRate');
  if (bitDepth !== 16 && bitDepth !== 32) throw new Error(`liveRecorder: unsupported bitDepth ${bitDepth}`);
  const seconds = Number.isFinite(maxSeconds) && maxSeconds > 0 ? maxSeconds : LIVE_RECORDER_MAX_SECONDS;
  const maxFrames = Math.max(1, Math.floor(sampleRate * seconds));
  const left = new Float32Array(maxFrames);
  const right = new Float32Array(maxFrames);
  let frames = 0;

  const push = (block = [EMPTY, EMPTY]) => {
    if (frames >= maxFrames) return 0;
    const l = block?.[0] ?? EMPTY;
    const r = block?.[1] ?? l;
    const available = Math.min(l.length ?? 0, r.length ?? 0, maxFrames - frames);
    if (available <= 0) return 0;
    left.set(l.subarray(0, available), frames);
    right.set(r.subarray(0, available), frames);
    frames += available;
    return available;
  };

  const stop = () => ({
    wavBuffer: encodeWav({ channels: [left.slice(0, frames), right.slice(0, frames)], sampleRate, bitDepth }),
    frames,
    sampleRate,
  });

  const reset = () => { frames = 0; left.fill(0); right.fill(0); };
  return {
    push, stop, reset, maxFrames, sampleRate, bitDepth,
    get frames() { return frames; },
    get isFull() { return frames >= maxFrames; },
    get seconds() { return frames / sampleRate; },
  };
}
