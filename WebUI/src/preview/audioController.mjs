import { BridgeWasm } from '../bridge/BridgeWasm.mjs';
import { BridgeNative, isNativeHostAvailable } from '../bridge/BridgeNative.mjs';
import { onLocaleChange, t } from '../i18n/abdmI18n.mjs';
import { buildSyncGraphPayload, createInstanceKeyRegistry, getParamEnumId, getParamNameFromEnum, getPortLocalIndex, getTextParamEnumId } from './wasmSync.mjs';
import { syncWarningText } from './syncWarnings.mjs';
import { toNorm } from './autoFaceplate.mjs';
import { getAbdmRoutingState } from '../ui/routingStore.mjs';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createAudioController({ toggleBtn, panicBtn, statusEl, mountEl, getRackState, onNotice, onStateChange }) {
  const nativeMode = isNativeHostAvailable();
  const bridge = nativeMode ? new BridgeNative() : new BridgeWasm();
  const keyRegistry = createInstanceKeyRegistry();
  let state = 'idle';
  let midiCount = 0;
  let unsubscribeTelemetry = null; let unsubscribeMidiOut = null; let startPromise = null;
  const midiActivityTimers = new Map();
  const loadedSamples = new Map();

  const updateStatus = (textOverride = null) => {
    onStateChange?.(state, nativeMode);
    if (toggleBtn) {
      const on = state === 'running';
      toggleBtn.setAttribute('aria-pressed', String(on));
      toggleBtn.textContent = nativeMode
        ? t(on ? 'status.nativeActive' : 'status.connectNative')
        : t(on ? 'status.audioOn' : 'status.activateAudio');
    }
    if (!statusEl) return;
    if (textOverride) { statusEl.textContent = textOverride; return; }
    if (state === 'running') {
      if (nativeMode) {
        const srKhz = ((bridge.hostInfo?.sampleRate || 48000) / 1000).toFixed(1).replace(/\.0$/, '');
        statusEl.textContent = t('status.nativeBadge', { sr: srKhz });
      } else {
        statusEl.textContent = midiCount > 0 ? t('status.wasmMidiBadge', { count: midiCount }) : t('status.wasmBadge');
      }
    } else {
      statusEl.textContent = state === 'error' ? t('status.audioError') : t('status.audioOff');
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
    mountEl.classList.toggle('is-signal-active', rms > 0.015);
    mountEl.classList.toggle('is-clip-active', rms > 0.78);
    for (const tel of mountEl.querySelectorAll('[data-telemetry]')) {
      const lvl = tel.getAttribute('data-telemetry') === 'clip' ? (rms > 0.78 ? 1 : 0) : clamp(rms * 1.4, 0, 1);
      tel.classList.toggle('is-active', lvl > 0.05); tel.style.setProperty('--led-level', lvl.toFixed(2));
    }
  };

  let lastSyncWarn = '';
  const syncRack = () => {
    if (state !== 'running' || !bridge.ready) return;
    const rack = getRackState();
    const payload = buildSyncGraphPayload({ modules: rack.modules, cables: rack.cables, specsById: rack.specsById, keyRegistry, includeNormalled: true, macroMap: rack.macroMap, getNorm01: toNorm, routing: getAbdmRoutingState() });
    bridge.syncGraph(payload);
    // Aviso con el primer cable descartado, sin repetirlo en cada sync.
    const detail = payload.warnings[0] ? syncWarningText(payload.warnings[0]) : '';
    if (detail && detail !== lastSyncWarn) { lastSyncWarn = detail; onNotice?.(t('notice.syncCableDropped', { detail }), 'warning'); }
    for (const [iid, samp] of loadedSamples) { const k = keyRegistry.get(iid); if (k) bridge.setModuleSample?.(k, samp); }
    for (const m of rack.modules || []) if (m.moduleId === 'quantizer') bridge.setModuleTuning?.(keyRegistry.get(m.instanceId), m.tuningTable || null);
  };

  const renderMidiOutActivity = (events) => {
    if (!mountEl || !Array.isArray(events)) return;
    for (const ev of events) {
      const instanceId = keyRegistry.findByKey(Number(ev.sourceKey) || 0);
      if (!instanceId) continue;
      const chassis = Array.from(mountEl.querySelectorAll('[data-instance-id]'))
        .find((node) => node.getAttribute('data-instance-id') === instanceId);
      if (!chassis) continue;
      chassis.classList.add('is-midi-active');
      const prev = midiActivityTimers.get(instanceId);
      if (prev) clearTimeout(prev);
      midiActivityTimers.set(instanceId, setTimeout(() => {
        chassis.classList.remove('is-midi-active');
        midiActivityTimers.delete(instanceId);
      }, 120));
    }
  };

  const assignMacro = (macroIndex, instanceId, moduleId, paramId, norm01 = -1) => {
    if (!bridge.ready) return;
    const instanceKey = instanceId ? keyRegistry.getOrAssign(instanceId) : 0;
    const enumId = instanceId && paramId ? getParamEnumId(moduleId, paramId) : 0;
    bridge.assignMacro?.(macroIndex, instanceKey, enumId, norm01);
  };

  const setMacroValue = (macroIndex, norm01) => {
    if (state === 'running' && bridge.ready && macroIndex > 0) bridge.setMacroValue?.(macroIndex, norm01);
  };

  const onMacroValues = (cb) => bridge.onMacroValues?.((updates) => {
    const mapped = updates.map((u) => {
      const instanceId = keyRegistry.findByKey(u.instanceKey);
      const inst = getRackState().modules?.find((m) => m.instanceId === instanceId);
      const paramId = inst ? getParamNameFromEnum(inst.moduleId, u.paramId) : '';
      return { ...u, instanceId, paramId };
    }).filter((u) => u.instanceId && u.paramId);
    if (mapped.length > 0) cb(mapped);
  }) ?? (() => {});

  const setParam = (instanceId, moduleId, paramId, value) => {
    if (state !== 'running' || !bridge.ready) return;
    const instanceKey = keyRegistry.getOrAssign(instanceId);
    const enumId = getParamEnumId(moduleId, paramId);
    if (instanceKey > 0 && enumId > 0) bridge.setParam(instanceKey, enumId, Number(value));
  };
  const setTextParam = (iid, mid, pid, text) => { if (state !== 'running' || !bridge.ready) return; const key = keyRegistry.getOrAssign(iid), id = getTextParamEnumId(mid, pid); if (key > 0 && id > 0) bridge.setTextParam?.(key, id, String(text ?? '')); };
  const ensureRunning = () => (!nativeMode && state !== 'running') ? (startPromise ||= startOrResume().finally(() => { startPromise = null; })) : Promise.resolve();
  const noteOn = (note, vel01 = 0.85) => { if (state === 'running' && bridge.ready) bridge.noteOn(note, vel01); else if (!nativeMode) ensureRunning().then(() => { if (state === 'running' && bridge.ready) bridge.noteOn(note, vel01); }); };
  const noteOff = (note) => { if (state === 'running' && bridge.ready) bridge.noteOff(note); };
  const pitchBend = (v) => { if (state === 'running' && bridge.ready) bridge.pitchBend?.(v); };
  const modWheel = (v) => { if (state === 'running' && bridge.ready) bridge.modWheel?.(v); };
  const panic = () => { if (bridge.ready) bridge.panic(); };

  const startOrResume = async () => {
    try {
      if (nativeMode && state === 'running') { syncRack(); updateStatus(); return; }
      if (!nativeMode && bridge.ctx && bridge.ready) {
        if (bridge.ctx.state === 'running') { await bridge.ctx.suspend(); panic(); bridge.clearTarget?.(); state = 'idle'; updateStatus(t('status.audioPaused')); return; }
        await bridge.resume(); state = 'running'; updateStatus(); syncRack();
        if (cpuMeterRequested) bridge.setCpuMeterEnabled?.(true);
        return;
      }

      if (toggleBtn) toggleBtn.disabled = true;
      updateStatus(t(nativeMode ? 'status.connectingNative' : 'status.startingAudio'));
      await bridge.start('/src/wasm/abdm_dsp.wasm', '/src/wasm/abdmWorklet.js');
      await bridge.resume();
      if (!unsubscribeTelemetry) unsubscribeTelemetry = bridge.onTelemetry(renderScope);
      if (!unsubscribeMidiOut && typeof bridge.onMidiOut === 'function') unsubscribeMidiOut = bridge.onMidiOut(renderMidiOutActivity);
      state = 'running';
      syncRack();
      if (cpuMeterRequested) bridge.setCpuMeterEnabled?.(true);
      bridge.enableWebMidi((names) => {
        midiCount = Array.isArray(names) ? names.length : 0;
        updateStatus();
      }).catch(() => {});
      updateStatus();
    } catch (err) {
      state = 'error';
      updateStatus(`${t('status.audioError')} (${err.message})`);
    } finally {
      if (toggleBtn) toggleBtn.disabled = false;
    }
  };

  toggleBtn?.addEventListener('click', startOrResume);
  panicBtn?.addEventListener('click', panic); window.addEventListener('blur', panic); onLocaleChange(() => updateStatus());
  document.addEventListener('keydown', (e) => { if (e.code === 'Escape') panic(); });

  updateStatus(); if (nativeMode) { bridge.onHostInfo(() => { syncRack(); updateStatus(); }); queueMicrotask(() => { startOrResume(); }); }

  let cpuMeterRequested = false; const setModuleSample = (iid, samp) => { if (!iid || !samp?.left?.length) return; loadedSamples.set(iid, samp); if (state === 'running' && bridge.ready) bridge.setModuleSample?.(keyRegistry.getOrAssign(iid), samp); };
  const setCpuMeterEnabled = (en) => { cpuMeterRequested = Boolean(en); bridge.setCpuMeterEnabled?.(cpuMeterRequested); };
  const setDiagnostic440 = (enabled) => { if (nativeMode && typeof bridge.setDiagnostic440 === 'function') { bridge.setDiagnostic440(Boolean(enabled)); return true; } return false; };
  const setTransport = (bpm, playing) => bridge.setTransport?.(bpm, playing);
  const clearTarget = () => bridge.clearTarget?.();
  const readSignalProbe = () => bridge.readSignalProbe?.() ?? null;
  const setSignalProbeTarget = (instanceId, portId, direction = 'in') => {
    if (!instanceId || !portId) { clearTarget(); return; }
    const instanceKey = keyRegistry.get(instanceId); const rack = getRackState(); const dir = direction === 'out' ? 'out' : 'in';
    const inst = (rack.modules ?? []).find((m) => m.instanceId === instanceId); const spec = rack.specsById?.get(inst?.moduleId);
    const portIndex = getPortLocalIndex(spec, portId, dir); if (!instanceKey || portIndex < 0) { clearTarget(); return; }
    bridge.setSignalProbeTarget?.(instanceKey, portIndex, dir);
  };
  return {
    bridge, keyRegistry, syncRack, setParam, setTextParam, assignMacro, setMacroValue, onMacroValues, setTransport, noteOn, noteOff, pitchBend, modWheel, panic, setDiagnostic440, setCpuMeterEnabled, setModuleSample, onTelemetry: (cb) => bridge.onTelemetry(cb),
    setSignalProbeTarget, clearTarget, readSignalProbe, ensureRunning,
    isRunning: () => state === 'running', isNative: () => nativeMode,
    getSampleRate: () => (nativeMode ? (bridge.hostInfo?.sampleRate || 48000) : (bridge.ctx?.sampleRate || 48000)),
  };
}
