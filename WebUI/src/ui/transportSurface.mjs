import '../../../../ABDShared/Assets/styles/components/compact-transport-bar.css';
import '../../../../ABDShared/Assets/styles/components/compact-transport-navbar.css';
import { CompactTransportBar } from '@abdsynths/shared/components';

export function mountAbdmTransportSurface({ audioCtrl, onPlay, onStop, onRecord } = {}) {
  const mount = document.getElementById('abdm-transport-mount');
  if (!mount || mount.dataset.trBound === '1') return null;
  mount.dataset.trBound = '1';

  let bpm = 120;
  let playing = false;
  const sync = () => audioCtrl?.setTransport?.(bpm, playing);

  const bar = new CompactTransportBar(mount, {
    orientation: 'navbar',
    showExtendedControls: false,
    initialBpm: bpm,
    labels: { play: 'Play', stop: 'Stop', record: 'Rec', loop: 'Loop', metro: 'Metro' },
    onPlay: () => { playing = true; sync(); onPlay?.(); },
    onStop: () => { playing = false; sync(); onStop?.(); },
    onRecord: (rec) => onRecord?.(rec),
    onTempoChange: (nextBpm) => {
      bpm = Math.max(20, Math.min(400, Number(nextBpm) || 120));
      sync();
    },
  });

  return bar;
}
