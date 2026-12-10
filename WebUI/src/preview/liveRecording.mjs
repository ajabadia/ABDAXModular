/** Sesion de grabacion WAV en vivo reutilizando ABDShared (modal movible + sesion WebAudio). */
import { createLiveRecordingSession } from '@abdsynths/shared/utils';
import { openRecordWavModal } from '@abdsynths/shared/components';

const fmtFileTime = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

export function createLiveRecording({
  getBridge,
  getDefaultName,
  getLocale,
  onStateChange,
  onError,
  maxSeconds,
} = {}) {
  const session = createLiveRecordingSession({
    getAudioSource: () => {
      const bridge = getBridge?.();
      return { ctx: bridge?.ctx, node: bridge?.node };
    },
    onStateChange,
    onError,
    defaultPrefix: 'abdm',
    maxSeconds,
  });

  const defaultName = () => {
    const base = String(getDefaultName?.() || 'ABDAXModular').replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
    return `${base || 'ABDAXModular'}-${fmtFileTime()}`;
  };

  const toggle = () => {
    if (session.isRecording()) return session.stop();
    const bridge = getBridge?.();
    if (!bridge?.ctx || !bridge?.node) { onError?.(new Error('audio')); return false; }
    return openRecordWavModal({
      defaultName: defaultName(),
      locale: getLocale?.() || 'es',
      onStart: (opts) => session.start(opts),
    });
  };

  return {
    start: (opts) => session.start(opts),
    stop: () => session.stop(),
    toggle,
    isRecording: () => session.isRecording(),
  };
}
