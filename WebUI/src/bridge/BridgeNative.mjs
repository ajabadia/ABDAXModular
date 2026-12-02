/* Puente nativo JUCE 9 WebView2 para ABDAXModular (< 140 lineas). */
export class BridgeNative {
  constructor(win = typeof window !== 'undefined' ? window : null) {
    this.win = win;
    this.ready = false;
    this.isNative = true;
    this.telemetryHandlers = new Set();
    this.hostInfoHandlers = new Set();
    this.hostInfo = { mode: 'native', sampleRate: 48000, standalone: true, apvtsMacros: 16 };
    this._boundTelemetry = null;
    this._boundMessage = null;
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

  async enableWebMidi() {
    return [];
  }

  noteOn(note, velocity01 = 0.85) {
    this._post({ type: 'noteOn', note: Number(note), velocity: Number(velocity01) });
  }

  noteOff(note) {
    this._post({ type: 'noteOff', note: Number(note) });
  }

  panic() {
    this._post({ type: 'allNotesOff' });
  }

  setParam(instanceKey, paramId, value) {
    this._post({
      type: 'setParam',
      instanceKey: Number(instanceKey),
      paramId: Number(paramId),
      value: Number(value),
    });
  }

  setTransport(bpm, playing) {
    this._post({ type: 'setTransport', bpm: Number(bpm), playing: Boolean(playing) });
  }

  syncGraph(payload) {
    if (!payload) return;
    this._post({
      type: 'syncGraph',
      nodes: payload.nodes ?? [],
      wires: payload.wires ?? [],
      params: payload.params ?? [],
      audioInKey: Number(payload.audioInKey ?? 0),
      audioOutKey: Number(payload.audioOutKey ?? 0),
    });
  }

  setDiagnostic440(enabled) {
    this._post({ type: 'setDiagnostic440', enabled: Boolean(enabled) });
  }

  onTelemetry(cb) {
    this.telemetryHandlers.add(cb);
    return () => this.telemetryHandlers.delete(cb);
  }

  onHostInfo(cb) {
    this.hostInfoHandlers.add(cb);
    return () => this.hostInfoHandlers.delete(cb);
  }

  dispose() {
    const backend = this.win?.__JUCE__?.backend;
    if (this._boundTelemetry && backend?.removeEventListener) {
      backend.removeEventListener('onNativeTelemetry', this._boundTelemetry);
    }
    if (this._boundMessage && this.win?.chrome?.webview?.removeEventListener) {
      this.win.chrome.webview.removeEventListener('message', this._boundMessage);
    }
    this.telemetryHandlers.clear();
    this.hostInfoHandlers.clear();
    this.ready = false;
  }

  _post(msg) {
    const backend = this.win?.__JUCE__?.backend;
    if (backend?.emitEvent) {
      backend.emitEvent('abdmEvent', msg);
      return;
    }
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
      if (data.type === 'telemetry') {
        const rms = Number(data.rms) || 0;
        const scope = Array.isArray(data.scope) && data.scope.length > 0
          ? Float32Array.from(data.scope)
          : (data.scope instanceof Float32Array ? data.scope : null);
        for (const cb of this.telemetryHandlers) cb({ rms, scope });
      }
    };
    this._boundTelemetry = onPayload;
    this._boundMessage = onPayload;
    this.win?.__JUCE__?.backend?.addEventListener?.('onNativeTelemetry', onPayload);
    this.win?.chrome?.webview?.addEventListener?.('message', onPayload);
  }
}

export const isNativeHostAvailable = () => BridgeNative.isAvailable();
