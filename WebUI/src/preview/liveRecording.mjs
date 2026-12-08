/** Sesion de grabacion real desde la salida del motor, sin tocar el audio en vivo. */
import { createLiveRecorder, LIVE_RECORDER_MAX_SECONDS } from '../io/liveRecorder.mjs';

const fmtFileTime = () => new Date().toISOString().replace(/[:.]/g, '-');

function downloadWav(wavBuffer, filename) {
  const blob = new Blob([wavBuffer], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export function createLiveRecording({ getBridge, onStateChange, onError, maxSeconds = LIVE_RECORDER_MAX_SECONDS } = {}) {
  let recorder = null; let processor = null; let recording = false; let seconds = 0; let timer = null;
  let sourceNode = null;
  const emit = () => onStateChange?.({ recording, recordingSeconds: seconds });
  const fail = (err) => onError?.(err);
  const disconnect = () => {
    try { sourceNode?.disconnect?.(processor); } catch { /* ya desconectado */ }
    try { processor?.disconnect?.(); } catch { /* ya desconectado */ }
    if (processor) processor.onaudioprocess = null;
    sourceNode = null; processor = null;
  };
  const updateSeconds = () => { seconds = recorder?.seconds ?? 0; emit(); };

  const stop = () => {
    if (!recording) return null;
    recording = false;
    if (timer) { clearInterval(timer); timer = null; }
    disconnect();
    try {
      const out = recorder?.stop?.() ?? null;
      if (out) {
        const file = `recording-${fmtFileTime()}.wav`;
        downloadWav(out.wavBuffer, file);
        seconds = out.frames / out.sampleRate;
      }
      recorder?.reset?.(); recorder = null; emit();
      return out;
    } catch (err) { recorder?.reset?.(); recorder = null; emit(); fail(err); return null; }
  };

  const start = async () => {
    if (recording) return null;
    try {
      const bridge = getBridge?.();
      const ctx = bridge?.ctx;
      const audioSource = bridge?.node;
      if (!ctx?.createScriptProcessor || !audioSource?.connect) throw new Error('audio');
      await bridge?.resume?.(); // si el contexto esta suspendido
      if (!audioSource.connect) throw new Error('audio');
      const sampleRate = Number(ctx.sampleRate) || 48000;
      recorder = createLiveRecorder({ sampleRate, bitDepth: 16, maxSeconds });
      sourceNode = audioSource;
      processor = ctx.createScriptProcessor(1024, 2, 2);
      processor.onaudioprocess = (event) => {
        if (!recording || !recorder) return;
        const input = event.inputBuffer;
        const l = input.getChannelData(0);
        const r = input.numberOfChannels > 1 ? input.getChannelData(1) : l;
        recorder.push([l, r]);
        for (let c = 0; c < event.outputBuffer.numberOfChannels; c += 1) event.outputBuffer.getChannelData(c).fill(0);
        updateSeconds();
        if (recorder.isFull) stop();
      };
      sourceNode.connect(processor);
      processor.connect(ctx.destination);
      recording = true; seconds = 0; emit();
      timer = setInterval(updateSeconds, 250);
      return true;
    } catch (err) { disconnect(); recorder?.reset?.(); recorder = null; recording = false; seconds = 0; emit(); fail(err); return false; }
  };

  const toggle = () => (recording ? stop() : start());
  return { start, stop, toggle, isRecording: () => recording };
}
