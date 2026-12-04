import '../../../../ABDShared/Assets/styles/components/chord-modal.css';
import {
  ChordModal, CHORD_TYPES, CHORD_ROOT_KEYS, DEFAULT_CHORD_STATE,
} from '../../../../ABDShared/Components/ChordMemory/index.js';

export function mountAbdmChordSurface({ audioCtrl } = {}) {
  const state = { ...DEFAULT_CHORD_STATE, polyMap: { ...(DEFAULT_CHORD_STATE.polyMap || {}) } };
  const activeByBase = new Map();
  const refCount = new Map();
  let modal = null;

  const getIntervals = (base) => {
    if (state.polyEnabled) {
      const key = CHORD_ROOT_KEYS[base % 12];
      const entry = state.polyMap?.[key];
      const typeIdx = Number(entry?.type ?? 0);
      return typeIdx > 0 ? (CHORD_TYPES[typeIdx]?.intervals || [0]) : [0];
    }
    if (state.chordEnabled) {
      return CHORD_TYPES[Number(state.chordType ?? 0)]?.intervals || [0];
    }
    return [0];
  };

  const midiProxy = {
    noteOn(base, vel) {
      const notes = [...new Set(getIntervals(base).map((i) => base + i).filter((n) => n >= 0 && n <= 127))];
      activeByBase.set(base, notes);
      for (const n of notes) {
        const count = refCount.get(n) || 0;
        refCount.set(n, count + 1);
        if (count === 0) audioCtrl?.noteOn(n, vel);
      }
    },
    noteOff(base) {
      const notes = activeByBase.get(base) || [base];
      activeByBase.delete(base);
      for (const n of notes) {
        const next = Math.max(0, (refCount.get(n) || 1) - 1);
        if (next === 0) {
          refCount.delete(n);
          audioCtrl?.noteOff(n);
        } else {
          refCount.set(n, next);
        }
      }
    },
    pitchBend: (v) => audioCtrl?.pitchBend(v),
    modWheel: (v) => audioCtrl?.modWheel(v),
    setParam: (...a) => audioCtrl?.setParam(...a),
    panic() {
      activeByBase.clear();
      refCount.clear();
      audioCtrl?.panic();
    },
  };

  const btn = document.getElementById('abdm-chords-btn');
  if (btn && btn.dataset.chordsBound !== '1') {
    btn.dataset.chordsBound = '1';
    btn.addEventListener('click', () => {
      if (modal) { modal.close?.(); modal = null; return; }
      modal = new ChordModal({
        locale: document.documentElement.lang || 'es',
        initialState: state,
        onParamChange: (k, v) => { state[k] = v; },
        onPolyChange: (k, entry) => { state.polyMap[k] = entry; },
        onClose: () => { modal = null; },
      });
      modal.open?.();
    });
  }

  (window.__abdmSurfaces ??= {}).chord = {
    exportState: () => ({ ...state, polyMap: { ...(state.polyMap || {}) } }),
    importState: (s) => { if (s) Object.assign(state, s); },
  };
  return midiProxy;
}
