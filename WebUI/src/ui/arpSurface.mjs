import '../../../../ABDShared/Assets/styles/components/groove-arpeggiator-modal.css';
import { GrooveArpeggiatorModal } from '../../../../ABDShared/Components/Arpeggiator/GrooveArpeggiatorModal.js';
import { DEFAULT_ARP_STATE } from '../../../../ABDShared/Components/Arpeggiator/grooveArpeggiatorContract.js';

const RATE_DIV = { '1/4': 1, '1/8': 2, '1/16': 4, '1/32': 8, '1/8T': 3, '1/16T': 6 };

export function mountAbdmArpSurface({ audioCtrl, getBpm = () => 120, onPrintToSeq } = {}) {
  const state = { ...DEFAULT_ARP_STATE, steps: [...(DEFAULT_ARP_STATE.steps || Array(32).fill(true))] };
  const held = new Set();
  const latched = new Set();
  let lastNotes = [60, 64, 67];
  let modal = null;
  let timer = null;
  let gateTimer = null;
  let stepIdx = 0;
  let noteIdx = 0;
  let activeNote = null;

  const stopNote = () => {
    if (gateTimer) { clearTimeout(gateTimer); gateTimer = null; }
    if (activeNote !== null) { audioCtrl?.noteOff(activeNote); activeNote = null; }
  };

  const stopClock = () => {
    if (timer) { clearInterval(timer); timer = null; }
    stopNote();
    modal?.setActiveStep?.(-1);
  };

  const buildPool = () => {
    const src = [...(held.size ? held : latched)].sort((a, b) => a - b);
    if (!src.length) return [];
    const octs = Math.max(1, Math.min(4, Number(state.octaves) || 1));
    const pool = [];
    for (let o = 0; o < octs; o++) {
      for (const n of src) if (n + o * 12 <= 127) pool.push(n + o * 12);
    }
    if (state.motif === 'down') pool.reverse();
    else if (state.motif === 'updown' && pool.length > 2) pool.push(...pool.slice(1, -1).reverse());
    return pool;
  };

  const tick = () => {
    const pool = buildPool();
    if (!state.enabled || !pool.length) { stopClock(); return; }
    const steps = state.steps || [];
    const len = steps.length || 16;
    const curStep = stepIdx % len;
    modal?.setActiveStep?.(curStep);
    stepIdx = (curStep + 1) % len;
    if (!steps[curStep]) return;

    stopNote();
    const note = state.motif === 'random'
      ? pool[Math.floor(Math.random() * pool.length)]
      : pool[noteIdx++ % pool.length];
    const div = RATE_DIV[state.rate] || 4;
    const stepMs = (60000 / Math.max(20, Number(getBpm()) || 120)) / div;
    const gateMs = Math.max(15, stepMs * Math.max(0.1, Math.min(0.95, (Number(state.gate) || 75) / 100)));
    activeNote = note;
    audioCtrl?.noteOn(note, 0.85);
    gateTimer = setTimeout(stopNote, gateMs);
  };

  const ensureClock = () => {
    const pool = buildPool();
    if (!state.enabled || !pool.length) { stopClock(); return; }
    if (timer) return;
    const div = RATE_DIV[state.rate] || 4;
    const stepMs = (60000 / Math.max(20, Number(getBpm()) || 120)) / div;
    tick();
    timer = setInterval(tick, stepMs);
  };

  const midiProxy = {
    noteOn(note, vel) {
      if (!state.enabled) { audioCtrl?.noteOn(note, vel); return; }
      if (state.latch && held.size === 0) latched.clear();
      held.add(note);
      lastNotes = [...held];
      if (state.latch) latched.add(note);
      ensureClock();
    },
    noteOff(note) {
      held.delete(note);
      if (!state.enabled) { audioCtrl?.noteOff(note); return; }
      if (!state.latch && held.size === 0) stopClock();
    },
    pitchBend: (v) => audioCtrl?.pitchBend(v),
    modWheel: (v) => audioCtrl?.modWheel(v),
    setParam: (...a) => audioCtrl?.setParam(...a),
    panic() { held.clear(); latched.clear(); stopClock(); audioCtrl?.panic(); },
  };

  const btn = document.getElementById('abdm-arp-btn');
  if (btn && btn.dataset.arpBound !== '1') {
    btn.dataset.arpBound = '1';
    btn.addEventListener('click', () => {
      if (modal?.isOpen?.()) { modal.close?.(); return; }
      if (!modal) {
        modal = new GrooveArpeggiatorModal({
          partIndex: 0,
          locale: document.documentElement.lang || 'es',
          stepCount: 16,
          initialState: state,
          onStepChange: (_p, idx, on) => { state.steps[idx] = on; },
          onParamChange: (_p, k, v) => {
            state[k] = v;
            if (k === 'rate' && timer) { clearInterval(timer); timer = null; ensureClock(); }
            if (k === 'enabled' && !v) stopClock();
          },
          onReset: () => { Object.assign(state, DEFAULT_ARP_STATE); stopClock(); },
          onPrintToSeq: (_p, arpState) => onPrintToSeq?.(arpState, lastNotes),
        });
      }
      modal.open?.();
    });
  }

  (window.__abdmSurfaces ??= {}).arp = {
    exportState: () => ({ ...state, steps: [...(state.steps || [])] }),
    importState: (s) => { if (s) { Object.assign(state, s); modal?.syncPart?.(0, state); } },
  };
  return midiProxy;
}
