/* Puente navegador (WASM + AudioWorklet + WebMIDI) para ABDAXModular (< 150 lineas). */
export class BridgeWasm {
  constructor() {
    this.ctx = null;
    this.node = null;
    this.ready = false;
    this.telemetryHandlers = new Set();
    this.midiAccess = null;
    this.readyPromise = null;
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
          for (const cb of this.telemetryHandlers) cb(msg);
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
        input.onmidimessage = (ev) => this._handleMidiBytes(ev.data);
      }
      onMidiStatus?.(names);
      return names;
    };
    this.midiAccess.onstatechange = () => bindInputs();
    return bindInputs();
  }

  _handleMidiBytes(bytes) {
    if (!bytes || bytes.length < 2) return;
    const status = bytes[0] & 0xF0;
    const d1 = bytes[1] & 0x7F;
    const d2 = bytes.length > 2 ? (bytes[2] & 0x7F) : 0;
    if (status === 0x90 && d2 > 0) this.noteOn(d1, d2 / 127);
    else if (status === 0x80 || (status === 0x90 && d2 === 0)) this.noteOff(d1);
    else if (status === 0xB0 && (d1 === 120 || d1 === 123)) this.panic();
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

  setParam(instanceKey, paramId, value) {
    this.node?.port.postMessage({ type: 'SET_PARAM', instanceKey, paramId, value });
  }

  setTransport(bpm, playing) {
    this.node?.port.postMessage({ type: 'SET_TRANSPORT', bpm, playing });
  }

  syncGraph(payload) {
    this.node?.port.postMessage({ type: 'SYNC_GRAPH', ...payload });
  }

  onTelemetry(cb) {
    this.telemetryHandlers.add(cb);
    return () => this.telemetryHandlers.delete(cb);
  }

  dispose() {
    if (this.node) {
      this.node.disconnect();
      this.node.port.onmessage = null;
    }
    this.ctx?.close();
    this.ready = false;
  }
}
