import '../../../../ABDShared/Assets/styles/components/mpc-pad-matrix.css';
import '../../../../ABDShared/Components/Pads/styles/mpc-pad-modal.css';
import { MpcPadModal } from '../../../../ABDShared/Components/Pads/MpcPadModal.js';

export function mountAbdmPadsSurface({ audioCtrl } = {}) {
  const btn = document.getElementById('abdm-pads-btn');
  if (!btn || btn.dataset.padsBound === '1') return null;
  btn.dataset.padsBound = '1';

  const owned = new Set();
  let modal = null;
  const releaseOwned = () => {
    for (const note of owned) audioCtrl?.noteOff(note);
    owned.clear();
  };

  btn.addEventListener('click', () => {
    if (modal) {
      modal.close?.();
      modal = null;
      releaseOwned();
      return;
    }
    modal = new MpcPadModal({
      partIndex: 0,
      locale: document.documentElement.lang || 'es',
      bpm: 120,
      mode: 'chromatic',
      onPadTrigger: (_part, _idx, note, vel) => {
        const v = Math.max(0.05, Math.min(1, (vel ?? 100) / 127));
        owned.add(note);
        audioCtrl?.noteOn(note, v);
      },
      onPadRelease: (_part, _idx, note) => {
        owned.delete(note);
        audioCtrl?.noteOff(note);
      },
      onClose: () => {
        modal = null;
        releaseOwned();
      },
    });
    modal.open?.();
  });

  return { releaseOwned };
}
