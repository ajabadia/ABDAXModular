/* Puente nativo JUCE 9 WebView2 para ABDAXModular (< 200 lineas). */
export class BridgeNative {
  constructor(win = typeof window !== 'undefined' ? window : null) {
    this.win = win;
    this.ready = false;
    this.isNative = true;
    this.telemetryHandlers = new Set(); this.hostInfoHandlers = new Set(); this.settingsHandlers = new Set();
    this.macroHandlers = new Set(); this.midiCcHandlers = new Set(); this.midiOutHandlers = new Set();
    this.hostInfo = { mode: 'native', sampleRate: 48000, standalone: true, apvtsMacros: 20 };
    this.systemSettings = this.loadLocalSettingsFallback();
    this._invokeId = 0; this._boundTelemetry = null; this._boundMessage = null; this._signalProbe = null;
  }
  static isAvailable(win = typeof window !== 'undefined' ? window : null) {
    const backend = win?.__JUCE__?.backend;
    return Boolean(backend?.emitEvent || win?.chrome?.webview?.postMessage);
  }

  async start() {
    if (this.ready) return;
    this._attachListeners();
    this.ready = true;
    this._post({ type: 'uiReady' });
  }

  async resume() {}
  async enableWebMidi() { return []; }
  noteOn(note, velocity01 = 0.85) { this._post({ type: 'noteOn', note: Number(note), velocity: Number(velocity01) }); }
  noteOff(note) { this._post({ type: 'noteOff', note: Number(note) }); }
  panic() { this._post({ type: 'allNotesOff' }); }
  pitchBend(v) { this._post({ type: 'pitchBend', value: Number(v) || 0 }); }
  modWheel(v) { this._post({ type: 'modWheel', value: Number(v) || 0 }); }

  setParam(instanceKey, paramId, value) {
    this._post({ type: 'setParam', instanceKey: Number(instanceKey), paramId: Number(paramId), value: Number(value) });
  }

  setTextParam(instanceKey, textParamId, text) { this._post({ type: 'setTextParam', instanceKey: Number(instanceKey), textParamId: Number(textParamId), text: String(text ?? '') }); }
  setTransport(bpm, playing) { this._post({ type: 'setTransport', bpm: Number(bpm), playing: Boolean(playing) }); }
  syncGraph(payload) {
    if (!payload) return;
    this._post({
      type: 'syncGraph',
      nodes: payload.nodes ?? [],
      wires: payload.wires ?? [],
      params: payload.params ?? [],
      textParams: payload.textParams ?? [],
      macros: payload.macros ?? [],
      routing: payload.routing ?? null,
      midiRoutes: payload.midiRoutes ?? [],
      audioBuses: payload.audioBuses ?? [],
      audioInKey: Number(payload.audioInKey ?? 0),
      audioOutKey: Number(payload.audioOutKey ?? 0),
    });
  }

  assignMacro(macroIndex, instanceKey, paramId, norm01 = -1) {
    this._post({ type: 'assignMacro', macroIndex: Number(macroIndex), instanceKey: Number(instanceKey), paramId: Number(paramId), norm01: Number(norm01) });
  }

  setMacroValue(macroIndex, norm01) {
    this._post({ type: 'setMacroValue', macroIndex: Number(macroIndex), norm01: Number(norm01) });
  }

  setDiagnostic440(enabled) { this._post({ type: 'setDiagnostic440', enabled: Boolean(enabled) }); } setCpuMeterEnabled(enabled) { this._post({ type: 'setCpuMeter', enabled: Boolean(enabled) }); }
  setSignalProbeTarget(instanceKey, portIndex, direction) { this._signalProbe = null; this._post({ type: 'setSignalProbeTarget', instanceKey: Number(instanceKey), portIndex: Number(portIndex), direction }); }
  clearTarget() { this._signalProbe = null; this._post({ type: 'clearTarget' }); } readSignalProbe() { return this._signalProbe ?? { value: 0, peak: 0, activeChannels: 1, valid: false }; }
  setModuleSample(instanceKey, { left, right, sampleRate } = {}) { if (!left?.length) return; const b64 = (f32) => { const u8 = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength); let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); }; this._post({ type: 'setModuleSample', instanceKey: Number(instanceKey), sampleRate: Number(sampleRate || 48000), leftB64: b64(left), rightB64: right?.length ? b64(right) : '' }); }

  loadLocalSettingsFallback() {
    const defaults = { workingDirectory: '', locale: 'es', colorScheme: 'dark' };
    try {
      const raw = this.win?.localStorage?.getItem('abdaxmodular.settings');
      if (raw) return { ...defaults, ...JSON.parse(raw) };
    } catch { /* ignore */ }
    return defaults;
  }

  updateSystemSettings(next) {
    this.systemSettings = { ...this.systemSettings, ...next };
    try { this.win?.localStorage?.setItem('abdaxmodular.settings', JSON.stringify(this.systemSettings)); } catch { /* ignore */ }
    this._post({ type: 'updateSystemSettings', ...this.systemSettings });
  }

  chooseWorkingDir() { this._post({ type: 'chooseWorkingDir' }); }

  getMidiDevices() {
    const inputs = this.hostInfo?.midiInputs;
    const outputs = this.hostInfo?.midiOutputs;
    return { isStandalone: Boolean(this.hostInfo?.standalone), inputs: Array.isArray(inputs) ? inputs : [], outputs: Array.isArray(outputs) ? outputs : [] };
  }

  refreshMidiDevices() { this._post({ type: 'refreshMidiDevices' }); }

  selectMidiInput(deviceId) { this._post({ type: 'selectMidiInput', deviceId: String(deviceId ?? '') }); }

  // NativeFunctions de JUCE (Source/Plugin/PluginEditor.cpp): Modules/ y presets del directorio.
  loadWorkingDirModules(dir) { return this._invokeNative('abdmLoadWorkingDirModules', dir); }
  saveWorkingDirFile(dir, relativePath, content) { return this._invokeNative('abdmSaveWorkingDirFile', JSON.stringify({ dir: String(dir ?? ''), path: String(relativePath ?? ''), content: String(content ?? '') })); }
  listWorkingDirFiles(dir, suffix) { return this._invokeNative('abdmListWorkingDirFiles', JSON.stringify({ dir: String(dir ?? ''), suffix: String(suffix ?? '') })); }
  readWorkingDirFile(dir, relativePath) { return this._invokeNative('abdmReadWorkingDirFile', JSON.stringify({ dir: String(dir ?? ''), path: String(relativePath ?? '') })); }

  // Protocolo de JUCE: se emite __juce__invoke y la respuesta llega como __juce__complete.
  // Se comprueba el registro antes de invocar: sin el, la promesa no se completaria nunca.
  _invokeNative(name, param) {
    const juce = this.win?.__JUCE__;
    const registered = juce?.initialisationData?.__juce__functions;
    const backend = juce?.backend;
    if (!backend?.emitEvent || !Array.isArray(registered) || !registered.includes(name)) return Promise.resolve(null);
    const resultId = ++this._invokeId;
    return new Promise((resolve) => {
      const onDone = (payload) => {
        const data = payload?.data ?? payload;
        if (Number(data?.promiseId) !== resultId) return;
        backend.removeEventListener?.('__juce__complete', onDone);
        resolve(data.result ?? null);
      };
      backend.addEventListener?.('__juce__complete', onDone);
      backend.emitEvent('__juce__invoke', { name, params: [String(param ?? '')], resultId });
    });
  }

  onTelemetry(cb) { this.telemetryHandlers.add(cb); return () => this.telemetryHandlers.delete(cb); }
  onHostInfo(cb) { this.hostInfoHandlers.add(cb); return () => this.hostInfoHandlers.delete(cb); }
  onSystemSettings(cb) { this.settingsHandlers.add(cb); return () => this.settingsHandlers.delete(cb); }
  onMacroValues(cb) { this.macroHandlers.add(cb); return () => this.macroHandlers.delete(cb); }
  onMidiCc(cb) { this.midiCcHandlers.add(cb); return () => this.midiCcHandlers.delete(cb); }
  onMidiOut(cb) { this.midiOutHandlers.add(cb); return () => this.midiOutHandlers.delete(cb); }

  dispose() {
    const backend = this.win?.__JUCE__?.backend;
    if (this._boundTelemetry) backend?.removeEventListener?.('onNativeTelemetry', this._boundTelemetry);
    if (this._boundMessage) this.win?.chrome?.webview?.removeEventListener?.('message', this._boundMessage);
    this.telemetryHandlers.clear();
    this.hostInfoHandlers.clear();
    this.settingsHandlers.clear();
    this.macroHandlers.clear();
    this.midiCcHandlers.clear();
    this.midiOutHandlers.clear();
    this.ready = false;
  }

  _post(msg) {
    const backend = this.win?.__JUCE__?.backend;
    if (backend?.emitEvent) { backend.emitEvent('abdmEvent', msg); return; }
    this.win?.chrome?.webview?.postMessage?.(msg);
  }

  _attachListeners() {
    if (this._boundTelemetry) return;
    const onPayload = (ev) => {
      const data = ev?.data ?? ev;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'hostInfo') {
        this.hostInfo = { ...this.hostInfo, ...data };
        for (const cb of this.hostInfoHandlers) cb(this.hostInfo);
        return;
      }
      if (data.type === 'systemSettings') {
        this.systemSettings = {
          workingDirectory: String(data.workingDirectory ?? ''),
          locale: String(data.locale ?? 'es'),
          colorScheme: String(data.colorScheme ?? 'dark'),
        };
        try { this.win?.localStorage?.setItem('abdaxmodular.settings', JSON.stringify(this.systemSettings)); } catch { /* ignore */ }
        for (const cb of this.settingsHandlers) cb(this.systemSettings);
        return;
      }
      if (data.type === 'macroValues' && Array.isArray(data.updates)) {
        for (const cb of this.macroHandlers) cb(data.updates);
        return;
      }
      if (data.type === 'midiCc') {
        const val01 = Math.max(0, Math.min(1, Number(data.value01 ?? (Number(data.value ?? 0) / 127))));
        const ev = { channel: Number(data.channel ?? 0) & 0x0F, cc: Number(data.cc ?? 0) & 0x7F, value01: val01, portId: String(data.portId ?? ''), portName: String(data.portName ?? '') };
        for (const cb of this.midiCcHandlers) cb(ev);
        return;
      }
      if (data.type === 'midiOutActivity' && Array.isArray(data.sourceKeys)) {
        const events = data.sourceKeys.map((sourceKey) => ({ sourceKey: Number(sourceKey) || 0 })).filter((ev) => ev.sourceKey > 0);
        for (const cb of this.midiOutHandlers) cb(events);
        return;
      }
      if (data.type === 'telemetry') {
        if (data.signalProbe !== undefined) this._signalProbe = data.signalProbe; else this._signalProbe = null;
        const rms = Number(data.rms) || 0;
        const scope = Array.isArray(data.scope) && data.scope.length > 0
          ? Float32Array.from(data.scope)
          : (data.scope instanceof Float32Array ? data.scope : null);
        for (const cb of this.telemetryHandlers) cb({ rms, scope, cpuTotal: data.cpuTotal, cpuNodes: data.cpuNodes, signalProbe: data.signalProbe });
      }
    };
    this._boundTelemetry = onPayload;
    this._boundMessage = onPayload;
    this.win?.__JUCE__?.backend?.addEventListener?.('onNativeTelemetry', onPayload);
    this.win?.chrome?.webview?.addEventListener?.('message', onPayload);
  }
}

export const isNativeHostAvailable = () => BridgeNative.isAvailable();
