/* Puente navegador (WASM + AudioWorklet + WebMIDI) para ABDAXModular. */
import { routeMidiOut } from './midiOutWire.mjs';

export class BridgeWasm {
  constructor() {
    this.ctx = null;
    this.node = null;
    this.ready = false;
    this.telemetryHandlers = new Set();
    this.midiCcHandlers = new Set();
    this.midiOutHandlers = new Set();
    this.macroHandlers = new Set();
    this.macros = new Map(); this.midiAccess = null; this.readyPromise = null; this._signalProbe = null;
  }

  async start(wasmUrl = '/src/wasm/abdm_dsp.wasm', workletUrl = '/src/wasm/abdmWorklet.js') {
    if (this.readyPromise) return this.readyPromise;
    this.readyPromise = this._boot(wasmUrl, workletUrl);
    return this.readyPromise;
  }

  async _boot(wasmUrl, workletUrl) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error('WebAudio no disponible en este navegador');
    this.ctx = new AudioCtx({ latencyHint: 'interactive' });

    const [wasmResp] = await Promise.all([
      fetch(wasmUrl),
      this.ctx.audioWorklet.addModule(workletUrl),
    ]);
    if (!wasmResp.ok) throw new Error(`HTTP ${wasmResp.status} al cargar ${wasmUrl}`);
    const binary = await wasmResp.arrayBuffer();

    this.node = new AudioWorkletNode(this.ctx, 'abdm-worklet-processor', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    });
    this.node.connect(this.ctx.destination);

    await new Promise((resolve, reject) => {
      this.node.port.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg) return;
        if (msg.type === 'WASM_READY') {
          this.ready = true;
          resolve();
        } else if (msg.type === 'WASM_ERROR') {
          reject(new Error(msg.message || 'Error iniciando WASM'));
        } else if (msg.type === 'TELEMETRY') {
          if (msg.signalProbe !== undefined) this._signalProbe = msg.signalProbe;
          for (const cb of this.telemetryHandlers) cb(msg);
        } else if (msg.type === 'MIDI_OUT') {
          routeMidiOut(this.midiAccess, msg.events || []);
          for (const cb of this.midiOutHandlers) cb(msg.events || []);
        }
      };
      this.node.port.postMessage({ type: 'INIT_WASM', binary, sampleRate: this.ctx.sampleRate }, [binary]);
    });
  }

  async resume() {
    if (this.ctx && this.ctx.state !== 'running') await this.ctx.resume();
  }

  async enableWebMidi(onMidiStatus) {
    if (!navigator.requestMIDIAccess) return [];
    this.midiAccess = await navigator.requestMIDIAccess();
    const bindInputs = () => {
      const names = [];
      for (const input of this.midiAccess.inputs.values()) {
        names.push(input.name || input.id);
        input.onmidimessage = (ev) => this._handleMidiBytes(ev.data, input);
      }
      onMidiStatus?.(names);
      return names;
    };
    this.midiAccess.onstatechange = () => bindInputs();
    return bindInputs();
  }

  _handleMidiBytes(bytes, port = null) {
    if (!bytes || bytes.length < 2) return;
    const status = bytes[0] & 0xF0;
    const d1 = bytes[1] & 0x7F;
    const d2 = bytes.length > 2 ? (bytes[2] & 0x7F) : 0;
    if (status === 0x90 && d2 > 0) this.noteOn(d1, d2 / 127);
    else if (status === 0x80 || (status === 0x90 && d2 === 0)) this.noteOff(d1);
    else if (status === 0xB0 && (d1 === 120 || d1 === 123)) this.panic();
    else if (status === 0xB0 && d1 < 120) {
      const ev = { channel: bytes[0] & 0x0F, cc: d1, value01: d2 / 127, portId: port?.id || '', portName: port?.name || '' };
      for (const cb of this.midiCcHandlers) cb(ev);
    }
  }

  noteOn(note, velocity01 = 0.85) {
    this.node?.port.postMessage({ type: 'NOTE_ON', note, velocity: velocity01 });
  }

  noteOff(note) {
    this.node?.port.postMessage({ type: 'NOTE_OFF', note });
  }

  panic() {
    this.node?.port.postMessage({ type: 'ALL_NOTES_OFF' });
  }

  pitchBend() {} modWheel() {}
  assignMacro(macroIndex, instanceKey, paramId, norm01 = -1) {
    const idx = Number(macroIndex) | 0;
    if (idx < 1 || idx > 16) return;
    if (!instanceKey || !paramId) { this.macros.delete(idx); return; }
    this.macros.set(idx, { instanceKey, paramId });
    if (norm01 >= 0) this.setMacroValue(idx, norm01);
  }
  setMacroValue(macroIndex, norm01) {
    const idx = Number(macroIndex) | 0;
    const m = this.macros.get(idx);
    if (!m) return;
    const v = Number(norm01) || 0;
    this.setParam(m.instanceKey, m.paramId, v);
    for (const cb of this.macroHandlers) cb([{ macroIndex: idx, instanceKey: m.instanceKey, paramId: m.paramId, value: v }]);
  }
  onMacroValues(cb) { this.macroHandlers.add(cb); return () => this.macroHandlers.delete(cb); }

  setParam(instanceKey, paramId, value) {
    this.node?.port.postMessage({ type: 'SET_PARAM', instanceKey, paramId, value });
  }

  setTextParam(instanceKey, textParamId, text) { this.node?.port.postMessage({ type: 'SET_TEXT_PARAM', instanceKey: Number(instanceKey), textParamId: Number(textParamId), text: String(text ?? '') }); }
  setTransport(bpm, playing) {
    this.node?.port.postMessage({ type: 'SET_TRANSPORT', bpm, playing });
  }

  syncGraph(payload) {
    this.node?.port.postMessage({ type: 'SYNC_GRAPH', ...payload });
  }

  setCpuMeterEnabled(enabled) {
    this.node?.port.postMessage({ type: 'SET_CPU_METER', enabled: Boolean(enabled) });
  }

  setModuleSample(instanceKey, { left, right, sampleRate } = {}) {
    if (!this.node || !left?.length) return;
    const lCopy = new Float32Array(left);
    const rCopy = right?.length ? new Float32Array(right) : null;
    const xfer = rCopy ? [lCopy.buffer, rCopy.buffer] : [lCopy.buffer];
    this.node.port.postMessage({ type: 'SET_MODULE_SAMPLE', instanceKey, left: lCopy, right: rCopy, sampleRate }, xfer);
  }
  setModuleTuning(instanceKey, table128) {
    if (!this.ready || !this.node || !instanceKey) return;
    const t = table128?.length >= 128 ? new Float32Array(table128.slice(0, 128)) : null;
    this.node.port.postMessage({ type: 'SET_MODULE_TUNING', instanceKey, table: t }, t ? [t.buffer] : []);
  }

  setSignalProbeTarget(instanceKey, portIndex, direction) { this._signalProbe = null; this.node?.port.postMessage({ type: 'SET_SIGNAL_PROBE_TARGET', instanceKey: instanceKey >>> 0, portIndex: Number(portIndex) | 0, direction }); }
  clearTarget() { this._signalProbe = null; this.node?.port.postMessage({ type: 'CLEAR_TARGET' }); }
  readSignalProbe() { return this._signalProbe ?? { value: 0, peak: 0, activeChannels: 1, valid: false }; }
  onTelemetry(cb) { this.telemetryHandlers.add(cb); return () => this.telemetryHandlers.delete(cb); } onMidiCc(cb) { this.midiCcHandlers.add(cb); return () => this.midiCcHandlers.delete(cb); } onMidiOut(cb) { this.midiOutHandlers.add(cb); return () => this.midiOutHandlers.delete(cb); }

  loadLocalSettingsFallback() {
    const defaults = { workingDirectory: '', locale: 'es', colorScheme: 'dark' };
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('abdaxmodular.settings') : null;
      if (raw) return { ...defaults, ...JSON.parse(raw) };
    } catch { /* ignore */ }
    return defaults;
  }

  updateSystemSettings(next) {
    const merged = { ...this.loadLocalSettingsFallback(), ...next };
    try { if (typeof localStorage !== 'undefined') localStorage.setItem('abdaxmodular.settings', JSON.stringify(merged)); } catch { /* ignore */ }
  }

  async chooseWorkingDir() {
    if (typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function') {
      try { const dir = await window.showDirectoryPicker(); return dir?.name || ''; } catch { return ''; }
    }
    return '';
  }
  getMidiDevices() {
    const mapPorts = (iter) => Array.from(iter || [], (p) => ({
      id: p.id, name: p.name || p.id, enabled: p.state === 'connected',
    }));
    return {
      isStandalone: false,
      inputs: mapPorts(this.midiAccess?.inputs?.values?.()),
      outputs: mapPorts(this.midiAccess?.outputs?.values?.()),
    };
  }
  onSystemSettings() { return () => {}; }

  dispose() {
    if (this.node) { this.node.disconnect(); this.node.port.onmessage = null; }
    this.telemetryHandlers.clear(); this.midiCcHandlers.clear(); this.midiOutHandlers.clear();
    this.macroHandlers.clear(); this.macros.clear();
    this.ctx?.close(); this.ready = false;
  }
}
