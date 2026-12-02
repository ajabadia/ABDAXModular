import { BridgeWasm } from '../bridge/BridgeWasm.mjs';
import { BridgeNative, isNativeHostAvailable } from '../bridge/BridgeNative.mjs';
import { buildSyncGraphPayload, createInstanceKeyRegistry, getParamEnumId } from './wasmSync.mjs';

const QWERTY_OFFSETS = {
  KeyQ: 0, Digit2: 1, KeyW: 2, Digit3: 3, KeyE: 4, KeyR: 5,
  Digit5: 6, KeyT: 7, Digit6: 8, KeyY: 9, Digit7: 10, KeyU: 11,
};

const isTextTarget = (el) => {
  const tag = el?.tagName;
  return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || el?.isContentEditable;
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createAudioController({ toggleBtn, panicBtn, statusEl, mountEl, getRackState }) {
  const nativeMode = isNativeHostAvailable();
  const bridge = nativeMode ? new BridgeNative() : new BridgeWasm();
  const keyRegistry = createInstanceKeyRegistry();
  const activeKeys = new Map();
  let state = 'idle';
  let octave = 3;
  let midiCount = 0;
  let unsubscribeTelemetry = null;

  const updateStatus = (textOverride = null) => {
    if (toggleBtn) {
      const on = state === 'running';
      toggleBtn.setAttribute('aria-pressed', String(on));
      toggleBtn.textContent = nativeMode ? (on ? 'Motor: NATIVO' : 'Conectar Nativo') : (on ? 'Audio: ON' : 'Activar Audio');
    }
    if (!statusEl) return;
    if (textOverride) { statusEl.textContent = textOverride; return; }
    if (state === 'running') {
      if (nativeMode) {
        const srKhz = ((bridge.hostInfo?.sampleRate || 48000) / 1000).toFixed(1).replace(/\.0$/, '');
        statusEl.textContent = `Nativo ${srKhz}k | Oct C${octave}`;
      } else {
        const midiTag = midiCount > 0 ? `MIDI:${midiCount}` : `Oct C${octave}`;
        statusEl.textContent = `Audio: ON (${midiTag})`;
      }
    } else {
      statusEl.textContent = state === 'error' ? 'Audio: ERROR' : 'Audio: OFF';
    }
  };

  const renderScope = ({ rms = 0, scope } = {}) => {
    if (!mountEl) return;
    const waves = mountEl.querySelectorAll('.preview-scope__wave');
    const readouts = mountEl.querySelectorAll('.preview-scope__readout');
    let d = '';
    if (scope && scope.length > 1) {
      const n = scope.length;
      const parts = new Array(n);
      for (let i = 0; i < n; i++) {
        const x = (2 + (i / (n - 1)) * 116).toFixed(1);
        const y = (22 - clamp(scope[i], -1, 1) * 18).toFixed(1);
        parts[i] = `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
      }
      d = parts.join(' ');
    }
    const dbText = rms < 1e-4 ? '-inf dB' : `${(20 * Math.log10(rms)).toFixed(1)} dB`;
    for (const w of waves) if (d) w.setAttribute('d', d);
    for (const r of readouts) r.textContent = dbText;
  };

  const syncRack = () => {
    if (state !== 'running' || !bridge.ready) return;
    const rack = getRackState();
    bridge.syncGraph(buildSyncGraphPayload({
      modules: rack.modules,
      cables: rack.cables,
      specsById: rack.specsById,
      keyRegistry,
      includeNormalled: true,
    }));
  };

  const setParam = (instanceId, moduleId, paramId, value) => {
    if (state !== 'running' || !bridge.ready) return;
    const instanceKey = keyRegistry.getOrAssign(instanceId);
    const enumId = getParamEnumId(moduleId, paramId);
    if (instanceKey > 0 && enumId > 0) bridge.setParam(instanceKey, enumId, Number(value));
  };

  const panic = () => {
    activeKeys.clear();
    if (bridge.ready) bridge.panic();
  };

  const startOrResume = async () => {
    try {
      if (nativeMode && state === 'running') { syncRack(); updateStatus(); return; }
      if (!nativeMode && bridge.ctx && bridge.ready) {
        if (bridge.ctx.state === 'running') {
          await bridge.ctx.suspend();
          panic();
          state = 'idle';
          updateStatus('Audio: PAUSA');
          return;
        }
        await bridge.resume();
        state = 'running';
        updateStatus();
        syncRack();
        return;
      }

      if (toggleBtn) toggleBtn.disabled = true;
      updateStatus(nativeMode ? 'Conectando Nativo...' : 'Audio: Iniciando...');
      await bridge.start('/src/wasm/abdm_dsp.wasm', '/src/wasm/abdmWorklet.js');
      await bridge.resume();
      if (!unsubscribeTelemetry) unsubscribeTelemetry = bridge.onTelemetry(renderScope);
      state = 'running';
      syncRack();
      bridge.enableWebMidi((names) => {
        midiCount = Array.isArray(names) ? names.length : 0;
        updateStatus();
      }).catch(() => {});
      updateStatus();
    } catch (err) {
      state = 'error';
      updateStatus(`Audio: ERROR (${err.message})`);
    } finally {
      if (toggleBtn) toggleBtn.disabled = false;
    }
  };

  toggleBtn?.addEventListener('click', startOrResume);
  panicBtn?.addEventListener('click', panic);

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || isTextTarget(document.activeElement)) return;
    if (e.code === 'Escape') { panic(); return; }
    if (e.code === 'BracketLeft' || e.code === 'Comma') { octave = Math.max(1, octave - 1); updateStatus(); return; }
    if (e.code === 'BracketRight' || e.code === 'Period') { octave = Math.min(6, octave + 1); updateStatus(); return; }
    if (e.repeat || !Object.hasOwn(QWERTY_OFFSETS, e.code)) return;
    if (state !== 'running' || !bridge.ready) return;
    const note = 12 * (octave + 1) + QWERTY_OFFSETS[e.code];
    activeKeys.set(e.code, note);
    bridge.noteOn(note, 0.85);
  });

  document.addEventListener('keyup', (e) => {
    const note = activeKeys.get(e.code);
    if (note === undefined) return;
    activeKeys.delete(e.code);
    if (bridge.ready) bridge.noteOff(note);
  });

  window.addEventListener('blur', panic);
  updateStatus();
  if (nativeMode) {
    bridge.onHostInfo(() => { syncRack(); updateStatus(); });
    queueMicrotask(() => { startOrResume(); });
  }

  const setDiagnostic440 = (enabled) => {
    if (nativeMode && typeof bridge.setDiagnostic440 === 'function') {
      bridge.setDiagnostic440(Boolean(enabled));
      return true;
    }
    return false;
  };

  return { syncRack, setParam, panic, setDiagnostic440, isRunning: () => state === 'running', isNative: () => nativeMode };
}
