import '../../../../ABDShared/Assets/styles/components/piano-roll.css';
import { PianoRollModal } from '../../../../ABDShared/Components/PianoRoll/pianoRollModal.js';

const PPQ = 96;
const RATE_DIV = { '1/4': 1, '1/8': 2, '1/16': 4, '1/32': 8, '1/8T': 3, '1/16T': 6 };

export function mountAbdmSeqSurface({ audioCtrl, getBpm = () => 120, onPlayingChange, onRecordingChange } = {}) {
  let sequence = { bars: 1, ppq: PPQ, mode: 'chromatic', notes: [], motion: [] };
  let modal = null;
  let playing = false;
  let timer = null;
  let lastTs = 0;
  let tick = 0;
  const activeNotes = new Set();

  const allNotesOff = () => {
    for (const n of activeNotes) audioCtrl?.noteOff(n);
    activeNotes.clear();
  };

  const stop = () => {
    if (!playing && !timer) return;
    playing = false;
    if (timer) { clearInterval(timer); timer = null; }
    allNotesOff();
    tick = 0;
    modal?.setPlaying?.(false);
    modal?.setPlayhead?.(0);
    onPlayingChange?.(false);
  };

  const stepTick = () => {
    const now = performance.now();
    const dtSec = Math.min(0.1, (now - lastTs) / 1000);
    lastTs = now;
    const totalTicks = Math.max(1, (sequence.bars || 1) * 4 * PPQ);
    const prev = tick;
    tick = (tick + dtSec * ((Number(getBpm()) || 120) / 60) * PPQ) % totalTicks;
    const wrapped = tick < prev;

    for (const n of sequence.notes || []) {
      const midi = Number(n.midiNote ?? n.midi);
      const start = Number(n.startTick ?? n.start ?? 0);
      const dur = Math.max(1, Number(n.durationTicks ?? n.dur ?? 24));
      const end = (start + dur) % totalTicks;
      const crossedStart = wrapped ? (start >= prev || start < tick) : (start >= prev && start < tick);
      const crossedEnd = wrapped ? (end >= prev || end < tick) : (end >= prev && end < tick);
      if (crossedEnd && activeNotes.has(midi)) {
        activeNotes.delete(midi);
        audioCtrl?.noteOff(midi);
      }
      if (crossedStart) {
        activeNotes.add(midi);
        audioCtrl?.noteOn(midi, Math.max(0.05, Math.min(1, (n.velocity ?? n.vel ?? 100) / 127)));
      }
    }
    modal?.setPlayhead?.(tick);
  };

  const start = () => {
    if (playing) return;
    playing = true;
    lastTs = performance.now();
    modal?.setPlaying?.(true);
    timer = setInterval(stepTick, 16);
    onPlayingChange?.(true);
  };

  const pianoBridge = {
    noteOn: (_ch, midiNote, vel01) => audioCtrl?.noteOn(midiNote, vel01),
    togglePlay: () => (playing ? stop() : start()),
    stop,
    setRecording: (on) => { modal?.setRecording?.(Boolean(on)); onRecordingChange?.(Boolean(on)); },
    setBars: (bars) => { sequence.bars = Math.max(1, Number(bars) || 1); },
    setSwing: (swing) => { sequence.swing = Number(swing) || 0; },
  };

  const ensureModal = () => {
    if (modal) return modal;
    modal = new PianoRollModal({
      partIndex: 0,
      locale: document.documentElement.lang || 'es',
      bridge: pianoBridge,
      onPatternChange: (seq) => { if (seq) sequence = seq; },
    });
    modal.setMode?.('chromatic');
    modal.loadSequence?.(sequence);
    return modal;
  };

  const printFromArp = (arpState, baseNotes = [60, 64, 67]) => {
    const src = (baseNotes?.length ? [...baseNotes] : [60, 64, 67]).sort((a, b) => a - b);
    const octs = Math.max(1, Math.min(4, Number(arpState?.octaves) || 1));
    const pool = [];
    for (let o = 0; o < octs; o++) for (const n of src) if (n + o * 12 <= 127) pool.push(n + o * 12);
    if (arpState?.motif === 'down') pool.reverse();
    else if (arpState?.motif === 'updown' && pool.length > 2) pool.push(...pool.slice(1, -1).reverse());
    const div = RATE_DIV[arpState?.rate] || 4;
    const stepTicks = Math.max(6, Math.round(PPQ / div));
    const gate = Math.max(0.1, Math.min(0.95, (Number(arpState?.gate) || 75) / 100));
    const steps = arpState?.steps || Array(16).fill(true);
    const notes = [];
    let pIdx = 0;
    for (let i = 0; i < steps.length; i++) {
      if (!steps[i] || !pool.length) continue;
      const startTick = i * stepTicks;
      if (startTick >= (sequence.bars || 1) * 4 * PPQ) break;
      notes.push({ midiNote: pool[pIdx++ % pool.length], startTick, durationTicks: Math.max(4, Math.round(stepTicks * gate)), velocity: 100 });
    }
    sequence = { ...sequence, mode: 'chromatic', notes };
    ensureModal().loadSequence?.(sequence);
    ensureModal().open?.();
  };

  const btn = document.getElementById('abdm-seq-btn');
  if (btn && btn.dataset.seqBound !== '1') {
    btn.dataset.seqBound = '1';
    btn.addEventListener('click', () => {
      if (modal?.isOpen?.()) { modal.close?.(); return; }
      ensureModal().open?.();
    });
  }

  const api = {
    start, stop, toggle: () => (playing ? stop() : start()),
    setRecording: (on) => ensureModal().setRecording?.(Boolean(on)),
    recordNoteOn: (n, vel01) => { if (modal?.isRecording?.()) modal.recordNoteOn?.(n, Math.round(vel01 * 127)); },
    recordNoteOff: (n) => { if (modal?.isRecording?.()) modal.recordNoteOff?.(n); },
    printFromArp,
    exportState: () => sequence,
    importState: (s) => { if (s) { sequence = s; modal?.loadSequence?.(sequence); } },
  };
  (window.__abdmSurfaces ??= {}).seq = api;
  return api;
}
