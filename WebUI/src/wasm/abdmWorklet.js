/* ABDAXModular AudioWorkletProcessor: ejecuta abdm_dsp.wasm en tiempo real. */
const MIDI_OUT_RECORD_BYTES = 32;
const MIDI_OUT_SLOTS = 64;
const TEXT_PARAM_BYTES = 1025; // 1024 caracteres UTF-8 + NUL, igual que kMaxTextParamBytes del C++

const hashPortId = (id) => {
  const text = String(id || '');
  if (!text || text === '*') return 0n;
  let hash = 1469598103934665603n;
  for (let i = 0; i < text.length; i++) {
    hash ^= BigInt(text.charCodeAt(i) & 0xFF);
    hash = BigInt.asUintN(64, hash * 1099511628211n);
  }
  return hash;
};

const routeChannel = (route) => {
  const value = route?.channel;
  if (value === 'all' || value === 'any' || value === 'omni' || value == null || value === '') return 0;
  return Math.max(0, Math.min(16, Number(value) || 0));
};

class AbdmWorkletProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.isReady = false;
    this.wasm = null;
    this.HEAPU8 = null; this.HEAPU32 = null; this.HEAPF32 = null;
    this.inLPtr = 0;
    this.inRPtr = 0;
    this.outLPtr = 0;
    this.outRPtr = 0;
    this.scopePtr = 0;
    this.midiOutPtr = 0; this.cpuKeysPtr = 0; this.cpuPctsPtr = 0;
    this.textParamPtr = 0; this.textEncoder = null;
    this.probeValuePtr = 0; this.probePeakPtr = 0; this.probeChannelsPtr = 0; this.signalProbeTarget = null;
    this.cpuMeterEnabled = false; this.telemetryCounter = 0;
    this.port.onmessage = (event) => this.handleMessage(event.data);
  }

  _updateMemoryViews() {
    const buf = this.wasm.memory.buffer;
    this.HEAPU8 = new Uint8Array(buf); this.HEAPU32 = new Uint32Array(buf); this.HEAPF32 = new Float32Array(buf);
  }

  handleMessage(data) {
    if (!data) return;
    if (data.type === 'INIT_WASM') {
      this.initWasm(data.binary, data.sampleRate || sampleRate);
      return;
    }
    if (!this.isReady || !this.wasm) return;
    const w = this.wasm;
    if (data.type === 'NOTE_ON') w.abdm_note_on?.(data.note | 0, Number(data.velocity ?? 0.85));
    else if (data.type === 'NOTE_OFF') w.abdm_note_off?.(data.note | 0);
    else if (data.type === 'ALL_NOTES_OFF') w.abdm_all_notes_off?.();
    else if (data.type === 'SET_PARAM') w.abdm_set_param?.(data.instanceKey >>> 0, data.paramId >>> 0, Number(data.value ?? 0));
    else if (data.type === 'SET_TRANSPORT') w.abdm_set_transport?.(Number(data.bpm ?? 120), data.playing ? 1 : 0);
    else if (data.type === 'SET_CPU_METER') {
      this.cpuMeterEnabled = Boolean(data.enabled);
      w.abdm_set_cpu_meter_enabled?.(this.cpuMeterEnabled ? 1 : 0);
    }
    else if (data.type === 'SET_MODULE_SAMPLE') this._setModuleSample(w, data);
    else if (data.type === 'SET_TEXT_PARAM') this._setTextParam(w, data);
    else if (data.type === 'SET_MODULE_TUNING') this._setModuleTuning(w, data);
    else if (data.type === 'SET_SIGNAL_PROBE_TARGET') {
      const portIndex = Math.max(0, Number(data.portIndex) | 0); const instanceKey = Number(data.instanceKey) >>> 0;
      this.signalProbeTarget = instanceKey ? { instanceKey, portIndex, direction: data.direction === 'out' ? 'out' : 'in' } : null;
      if (this.signalProbeTarget) w.abdm_set_signal_probe_target?.(instanceKey, portIndex, data.direction === 'out' ? 0 : 1); else w.abdm_clear_target?.();
    }
    else if (data.type === 'CLEAR_TARGET' || data.type === 'CLEAR_SIGNAL_PROBE_TARGET') { this.signalProbeTarget = null; w.abdm_clear_target?.(); }
    else if (data.type === 'SYNC_GRAPH') this._syncGraph(w, data);
  }

  _syncGraph(w, d) {
    w.abdm_reset_graph_builder?.();
    const keyByInstance = new Map();
    for (const n of (d.nodes || [])) {
      if (n.instanceId) keyByInstance.set(n.instanceId, n.instanceKey >>> 0);
      w.abdm_builder_add_module?.(n.instanceKey >>> 0, (n.moduleIdEnum ?? n.moduleId) >>> 0);
      if (n.bypassed) w.abdm_builder_set_bypassed?.(n.instanceKey >>> 0, 1);
    }
    for (const c of (d.wires || [])) w.abdm_builder_add_wire?.(c.fromKey >>> 0, c.fromPort | 0, c.toKey >>> 0, c.toPort | 0, c.normalled ? 1 : 0);
    const applyRoutes = (bucket, setter) => {
      for (const [instanceId, route] of Object.entries(bucket || {})) {
        const key = keyByInstance.get(instanceId);
        if (key && route) setter(key, hashPortId(route.portId), routeChannel(route));
      }
    };
    applyRoutes(d.routing?.midiInputs, (key, hash, channel) => w.abdm_builder_set_midi_route?.(key, hash, channel));
    applyRoutes(d.routing?.midiOutputs, (key, hash, channel) => w.abdm_builder_set_midi_out_route?.(key, hash, channel));
    w.abdm_builder_commit?.((d.audioInKey || 0) >>> 0, (d.audioOutKey || 0) >>> 0);
    if (this.signalProbeTarget) { const p = this.signalProbeTarget; w.abdm_set_signal_probe_target?.(p.instanceKey, p.portIndex, p.direction === 'out' ? 0 : 1); }
    for (const p of (d.params || [])) w.abdm_set_param?.(p.instanceKey >>> 0, p.paramId >>> 0, Number(p.value ?? 0));
    for (const p of (d.textParams || [])) this._setTextParam(w, p);
  }

  _setModuleSample(w, d) {
    if (!w.abdm_set_module_sample || !d.left?.length) return;
    const n = d.left.length | 0;
    const bytes = n * 4;
    const ptrL = w.malloc(bytes);
    const ptrR = d.right?.length === n ? w.malloc(bytes) : 0;
    if (this.HEAPF32.buffer !== w.memory.buffer) this._updateMemoryViews();
    this.HEAPF32.set(d.left, ptrL >> 2);
    if (ptrR) this.HEAPF32.set(d.right, ptrR >> 2);
    w.abdm_set_module_sample(d.instanceKey >>> 0, ptrL, ptrR, n, Number(d.sampleRate || 48000));
    w.free(ptrL);
    if (ptrR) w.free(ptrR);
  }

  _setModuleTuning(w, d) {
    if (!w.abdm_set_module_tuning) return;
    if (!d.table?.length) { w.abdm_set_module_tuning(d.instanceKey >>> 0, 0, 0); return; }
    const ptr = w.malloc(128 * 4);
    if (this.HEAPF32.buffer !== w.memory.buffer) this._updateMemoryViews();
    this.HEAPF32.set(d.table.subarray(0, 128), ptr >> 2);
    w.abdm_set_module_tuning(d.instanceKey >>> 0, ptr, 128);
    w.free(ptr);
  }

  _setTextParam(w, d) {
    if (!w.abdm_set_text_param || !this.textParamPtr) return;
    // El AudioWorklet no tiene TextEncoder: se codifica UTF-8 a mano en el heap y solo
    // se copian bytes, ninguna formula se compila aqui.
    const text = String(d.text ?? '');
    if (this.HEAPU8.buffer !== w.memory.buffer) this._updateMemoryViews();
    const heap = this.HEAPU8;
    const stop = this.textParamPtr + TEXT_PARAM_BYTES - 1;
    let out = this.textParamPtr;
    for (let i = 0; i < text.length && out < stop; i += 1) {
      let cp = text.charCodeAt(i);
      if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < text.length) {
        const lo = text.charCodeAt(i + 1);
        if (lo >= 0xdc00 && lo <= 0xdfff) { cp = 0x10000 + ((cp - 0xd800) << 10) + (lo - 0xdc00); i += 1; }
      }
      if (cp < 0x80) heap[out++] = cp;
      else if (cp < 0x800) { heap[out++] = 0xc0 | (cp >> 6); if (out < stop) heap[out++] = 0x80 | (cp & 0x3f); }
      else if (cp < 0x10000) { heap[out++] = 0xe0 | (cp >> 12); if (out < stop) heap[out++] = 0x80 | ((cp >> 6) & 0x3f); if (out < stop) heap[out++] = 0x80 | (cp & 0x3f); }
      else { heap[out++] = 0xf0 | (cp >> 18); if (out < stop) heap[out++] = 0x80 | ((cp >> 12) & 0x3f); if (out < stop) heap[out++] = 0x80 | ((cp >> 6) & 0x3f); if (out < stop) heap[out++] = 0x80 | (cp & 0x3f); }
    }
    heap[out] = 0;
    w.abdm_set_text_param(d.instanceKey >>> 0, d.textParamId >>> 0, this.textParamPtr);
  }

  async initWasm(wasmBinary, sr) {
    try {
      const base = {
        __cxa_throw: () => {},
        _abort_js: () => {},
        abort: () => {},
        emscripten_notify_memory_growth: () => this._updateMemoryViews(),
        emscripten_resize_heap: (requested) => {
          const cur = this.HEAPU8 ? this.HEAPU8.length : 0;
          const pages = Math.max(1, ((requested - cur + 65535) / 65536) | 0);
          try { this.wasm.memory.grow(pages); this._updateMemoryViews(); return 1; } catch { return 0; }
        },
        clock_time_get: (_c, _p, pt) => {
          if (this.wasm?.memory && pt) new DataView(this.wasm.memory.buffer).setBigUint64(pt, BigInt(Math.floor((currentTime || 0) * 1e9)), true);
          return 0;
        },
      };
      const proxy = new Proxy(base, { get: (t, p) => (p in t ? t[p] : () => 0) });
      const compiled = await WebAssembly.compile(wasmBinary);
      const importObj = { env: proxy, wasi_snapshot_preview1: proxy, a: proxy };
      for (const imp of WebAssembly.Module.imports(compiled)) if (!(imp.module in importObj)) importObj[imp.module] = proxy;

      const instance = await WebAssembly.instantiate(compiled, importObj);
      this.wasm = instance.exports;
      if (!this.wasm?.memory || typeof this.wasm.abdm_init_engine !== 'function') throw new Error('WASM missing ABDAXModular exports');
      if (this.wasm.__wasm_call_ctors) this.wasm.__wasm_call_ctors();
      else this.wasm._initialize?.();

      this._updateMemoryViews();
      this.wasm.abdm_init_engine(sr || 48000);
      this.inLPtr = this.wasm.malloc(2048);
      this.inRPtr = this.wasm.malloc(2048);
      this.outLPtr = this.wasm.malloc(2048);
      this.outRPtr = this.wasm.malloc(2048);
      this.scopePtr = this.wasm.malloc(512);
      this.midiOutPtr = this.wasm.malloc(MIDI_OUT_RECORD_BYTES * MIDI_OUT_SLOTS);
      this.cpuKeysPtr = this.wasm.malloc(1024); this.cpuPctsPtr = this.wasm.malloc(1024);
      this.probeValuePtr = this.wasm.malloc(4); this.probePeakPtr = this.wasm.malloc(4); this.probeChannelsPtr = this.wasm.malloc(4);
      this.textParamPtr = this.wasm.malloc(TEXT_PARAM_BYTES);
      if (this.HEAPF32.buffer !== this.wasm.memory.buffer) this._updateMemoryViews();
      this.isReady = true;
      this.port.postMessage({ type: 'WASM_READY', sampleRate: sr || 48000 });
    } catch (err) {
      this.port.postMessage({ type: 'WASM_ERROR', message: String(err?.message || err) });
    }
  }

  process(inputs, outputs) {
    const out = outputs[0];
    if (!this.isReady || !out || out.length === 0) return true;
    const outL = out[0];
    const outR = out.length > 1 ? out[1] : null;
    const n = outL.length;
    if (n <= 0 || n > 512) return true;

    const extIn = inputs[0];
    const hasIn = extIn && extIn.length > 0 && extIn[0]?.length >= n;
    if (this.HEAPF32.buffer !== this.wasm.memory.buffer) this._updateMemoryViews();
    if (hasIn) {
      this.HEAPF32.set(extIn[0].subarray(0, n), this.inLPtr >> 2);
      this.HEAPF32.set((extIn[1] || extIn[0]).subarray(0, n), this.inRPtr >> 2);
    }

    this.wasm.abdm_process_audio(hasIn ? this.inLPtr : 0, hasIn ? this.inRPtr : 0, this.outLPtr, this.outRPtr, n);
    if (this.HEAPF32.buffer !== this.wasm.memory.buffer) this._updateMemoryViews();

    const offL = this.outLPtr >> 2;
    const offR = this.outRPtr >> 2;
    outL.set(this.HEAPF32.subarray(offL, offL + n));
    if (outR) outR.set(this.HEAPF32.subarray(offR, offR + n));

    this._drainMidiOut();

    if (++this.telemetryCounter >= 12) {
      this.telemetryCounter = 0;
      const rms = this.wasm.abdm_get_peak_rms ? this.wasm.abdm_get_peak_rms() : 0;
      const scCount = this.wasm.abdm_read_scope ? this.wasm.abdm_read_scope(this.scopePtr, 128) : 0;
      const scope = new Float32Array(scCount > 0 ? scCount : n);
      if (scCount > 0) scope.set(this.HEAPF32.subarray(this.scopePtr >> 2, (this.scopePtr >> 2) + scCount));
      else scope.set(outL);
      const msg = { type: 'TELEMETRY', rms, scope };
      if (this.signalProbeTarget) msg.signalProbe = this._readSignalProbe(this.wasm);
      if (this.cpuMeterEnabled && this.wasm.abdm_read_node_cpu) {
        if (this.HEAPU8.buffer !== this.wasm.memory.buffer) this._updateMemoryViews();
        msg.cpuTotal = this.wasm.abdm_get_total_cpu_pct ? this.wasm.abdm_get_total_cpu_pct() : 0;
        const cnt = this.wasm.abdm_read_node_cpu(this.cpuKeysPtr, this.cpuPctsPtr, 256) | 0;
        const u32 = new Uint32Array(this.wasm.memory.buffer, this.cpuKeysPtr, cnt);
        const f32 = new Float32Array(this.wasm.memory.buffer, this.cpuPctsPtr, cnt);
        const nodes = new Array(cnt);
        for (let i = 0; i < cnt; i++) nodes[i] = { key: u32[i], pct: f32[i] };
        msg.cpuNodes = nodes;
      }
      this.port.postMessage(msg, [scope.buffer]);
    }
    return true;
  }

  _readSignalProbe(w) {
    if (!w.abdm_read_signal_probe || !this.probeValuePtr || !this.probePeakPtr || !this.probeChannelsPtr) return { value: 0, peak: 0, activeChannels: 1, valid: false };
    const ok = w.abdm_read_signal_probe(this.probeValuePtr, this.probePeakPtr, this.probeChannelsPtr);
    if (this.HEAPF32.buffer !== w.memory.buffer) this._updateMemoryViews();
    const value = this.HEAPF32[this.probeValuePtr >> 2]; const peak = this.HEAPF32[this.probePeakPtr >> 2]; const channels = this.HEAPU32[this.probeChannelsPtr >> 2] | 0;
    return { value: Number.isFinite(value) ? value : 0, peak: Number.isFinite(peak) ? peak : 0, activeChannels: Math.max(1, Math.min(16, channels || 1)), valid: Boolean(ok) };
  }

  _drainMidiOut() {
    if (!this.midiOutPtr || !this.wasm.abdm_drain_midi_out) return;
    if (this.HEAPU8.buffer !== this.wasm.memory.buffer) this._updateMemoryViews();
    const count = this.wasm.abdm_drain_midi_out(this.midiOutPtr, MIDI_OUT_SLOTS) | 0;
    if (count <= 0) return;
    const view = new DataView(this.wasm.memory.buffer, this.midiOutPtr, count * MIDI_OUT_RECORD_BYTES);
    const events = [];
    for (let i = 0; i < count; i++) {
      const offset = i * MIDI_OUT_RECORD_BYTES;
      events.push({
        kind: view.getUint8(offset),
        channel: view.getUint8(offset + 1),
        note: view.getInt32(offset + 4, true),
        controller: view.getInt32(offset + 8, true),
        value: view.getFloat32(offset + 12, true),
        portHash: view.getBigUint64(offset + 16, true).toString(16),
        sourceKey: view.getUint32(offset + 24, true),
      });
    }
    this.port.postMessage({ type: 'MIDI_OUT', events });
  }
}

registerProcessor('abdm-worklet-processor', AbdmWorkletProcessor);
