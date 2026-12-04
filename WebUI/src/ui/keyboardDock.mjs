import { createKeyboard } from '@abdsynths/midi-keyb';
import { mountAbdmPadsSurface } from './padsSurface.mjs';
import { mountAbdmDeckSurface } from './deckSurface.mjs';
import { mountAbdmChordSurface } from './chordSurface.mjs';
import { mountAbdmTransportSurface } from './transportSurface.mjs';
import { mountAbdmArpSurface } from './arpSurface.mjs';
import { mountAbdmSeqSurface } from './seqSurface.mjs';
import { mountAbdmPatchbayMatrix } from './patchbayMatrixModal.mjs';
import { mountAbdmMidiLearn } from './midiLearnStore.mjs';
import { mountAbdmRoutingStore } from './routingStore.mjs';

const STORAGE_COLLAPSED = 'abdm.kbdCollapsed';

const readCollapsed = () => {
  try {
    const saved = localStorage.getItem(STORAGE_COLLAPSED);
    return saved === null ? true : saved === '1';
  } catch {
    return true;
  }
};

export function mountAbdmKeyboardDock({ audioCtrl, onNotice } = {}) {
  const dock = document.querySelector('.abdm-keyboard-dock');
  const initialCollapsed = readCollapsed();
  if (dock) dock.classList.toggle('is-collapsed', initialCollapsed);
  const chordOut = mountAbdmChordSurface({ audioCtrl });
  let trBar = null;
  const seq = mountAbdmSeqSurface({
    audioCtrl: chordOut,
    getBpm: () => trBar?.getState?.().bpm ?? 120,
    onPlayingChange: (on) => {
      trBar?.setPlaying?.(on);
      audioCtrl?.setTransport?.(trBar?.getState?.().bpm ?? 120, on);
    },
    onRecordingChange: (rec) => trBar?.setRecording?.(rec),
  });
  trBar = mountAbdmTransportSurface({
    audioCtrl,
    onPlay: () => seq.start(),
    onStop: () => seq.stop(),
    onRecord: (rec) => seq.setRecording(rec),
  });
  const arpOut = mountAbdmArpSurface({
    audioCtrl: chordOut,
    getBpm: () => trBar?.getState?.().bpm ?? 120,
    onPrintToSeq: (arpState, notes) => seq.printFromArp(arpState, notes),
  });
  const midiOut = {
    noteOn: (n, v) => { seq.recordNoteOn(n, v); arpOut.noteOn(n, v); },
    noteOff: (n) => { seq.recordNoteOff(n); arpOut.noteOff(n); },
    pitchBend: (v) => arpOut.pitchBend(v),
    modWheel: (v) => arpOut.modWheel(v),
    setParam: (...a) => arpOut.setParam(...a),
    panic: () => arpOut.panic(),
  };

  const keyboard = createKeyboard({
    containerId: 'piano-keyboard',
    wheelPitchId: 'pitch-wheel-container',
    wheelModId: 'mod-wheel-container',
    octUpId: 'oct-up',
    octDownId: 'oct-down',
    ledUpId: 'led-up',
    ledDownId: 'led-down',
    transposeBtnId: 'kbd-transpose-btn',
    transposeValId: 'kbd-transpose-val',
    transposeLedId: 'led-transpose',
    onNoteOn: (note, vel) => {
      const v = Math.max(0.05, Math.min(1, vel > 1 ? vel / 127 : vel));
      midiOut?.noteOn(note, v);
    },
    onNoteOff: (note) => midiOut?.noteOff(note),
    onPitchBend: (val) => midiOut?.pitchBend(val),
    onModWheel: (val) => midiOut?.modWheel(val),
    onPanic: () => midiOut?.panic(),
    onTransposeNotice: (msg) => onNotice?.(msg),
    onCollapseChange: (collapsed) => {
      dock?.classList.toggle('is-collapsed', Boolean(collapsed));
      try { localStorage.setItem(STORAGE_COLLAPSED, collapsed ? '1' : '0'); } catch { /* ignore */ }
    },
    config: {
      numOctaves: 4,
      startNote: 36,
      maxOctaveShift: 3,
      enableWheels: true,
      enablePanic: true,
      enableIvoryTexture: true,
      enableQwerty: true,
      showQwertyLabels: true,
      enableHold: true,
      enableRetrig: true,
      enableSustain: true,
      enableTouch: true,
      enableResizeObserver: true,
      enableCollapse: true,
      collapsed: initialCollapsed,
    },
  });

  if (initialCollapsed && typeof keyboard?.setCollapsed === 'function') {
    keyboard.setCollapsed(true);
  }
  mountAbdmPadsSurface({ audioCtrl: midiOut });
  mountAbdmDeckSurface({ audioCtrl });
  mountAbdmMidiLearn({ audioCtrl, onNotice });
  mountAbdmRoutingStore();
  mountAbdmPatchbayMatrix();
  return keyboard;
}
