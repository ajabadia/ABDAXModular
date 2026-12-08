/**
 * Render offline de un patch a WAV usando abdm_dsp.wasm (sin tocar el audio en vivo).
 * Carga el WASM, sincroniza el grafo, procesa por bloques y codifica con wavCodec.
 */
import { encodeWav } from './wavCodec.mjs';
import { buildSyncGraphPayload, createInstanceKeyRegistry } from '../preview/wasmSync.mjs';

const BLOCK = 256;
const hashPortId = (id) => {
  const text = String(id || '');
  if (!text || text === '*') return 0n;
  let h = 1469598103934665603n;
  for (let i = 0; i < text.length; i++) { h ^= BigInt(text.charCodeAt(i) & 0xff); h = BigInt.asUintN(64, h * 1099511628211n); }
  return h;
};
const routeChannel = (route) => { const v = route?.channel; if (v === 'all' || v === 'any' || v === 'omni' || v == null || v === '') return 0; return Math.max(0, Math.min(16, Number(v) || 0)); };
const defaultLoadWasm = async (url = '/src/wasm/abdm_dsp.wasm') => { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status} al cargar ${url}`); return r.arrayBuffer(); };

async function instantiateAbdm(binary, sampleRate) {
  let wasm = null; let heapF32 = null; let heapU8 = null;
  const refresh = () => { const b = wasm.memory.buffer; heapF32 = new Float32Array(b); heapU8 = new Uint8Array(b); };
  const base = {
    __cxa_throw: () => {}, _abort_js: () => {}, abort: () => {},
    emscripten_notify_memory_growth: () => refresh(),
    emscripten_resize_heap: (req) => { try { wasm.memory.grow(Math.max(1, ((req - heapU8.length + 65535) / 65536) | 0)); refresh(); return 1; } catch { return 0; } },
    clock_time_get: () => 0,
  };
  const proxy = new Proxy(base, { get: (t, p) => (p in t ? t[p] : () => 0) });
  const compiled = await WebAssembly.compile(binary);
  const importObj = { env: proxy, wasi_snapshot_preview1: proxy, a: proxy };
  for (const imp of WebAssembly.Module.imports(compiled)) if (!(imp.module in importObj)) importObj[imp.module] = proxy;
  const inst = await WebAssembly.instantiate(compiled, importObj);
  wasm = inst.exports;
  if (!wasm?.memory || typeof wasm.abdm_init_engine !== 'function') throw new Error('WASM missing ABDAXModular exports');
  (wasm.__wasm_call_ctors || wasm._initialize || (() => {}))();
  refresh();
  wasm.abdm_init_engine(sampleRate);
  return { wasm, get heapF32() { return heapF32; }, refresh };
}

function syncGraph(wasm, payload) {
  wasm.abdm_reset_graph_builder?.();
  const keyByInstance = new Map();
  for (const n of (payload.nodes || [])) { if (n.instanceId) keyByInstance.set(n.instanceId, n.instanceKey >>> 0); wasm.abdm_builder_add_module?.(n.instanceKey >>> 0, (n.moduleIdEnum ?? n.moduleId) >>> 0); }
  for (const c of (payload.wires || [])) wasm.abdm_builder_add_wire?.(c.fromKey >>> 0, c.fromPort | 0, c.toKey >>> 0, c.toPort | 0, c.normalled ? 1 : 0);
  const apply = (bucket, setter) => { for (const [id, route] of Object.entries(bucket || {})) { const key = keyByInstance.get(id); if (key && route) setter(key, hashPortId(route.portId), routeChannel(route)); } };
  apply(payload.routing?.midiInputs, (k, h, ch) => wasm.abdm_builder_set_midi_route?.(k, h, ch));
  apply(payload.routing?.midiOutputs, (k, h, ch) => wasm.abdm_builder_set_midi_out_route?.(k, h, ch));
  wasm.abdm_builder_commit?.((payload.audioInKey || 0) >>> 0, (payload.audioOutKey || 0) >>> 0);
  for (const p of (payload.params || [])) wasm.abdm_set_param?.(p.instanceKey >>> 0, p.paramId >>> 0, Number(p.value ?? 0));
}

/**
 * Renderiza un patch a WAV offline.
 * midiEvents: [{frame, type:'noteOn'|'noteOff', note, velocity}]
 * loadWasm: async (url) => ArrayBuffer (inyectable para tests)
 */
export async function renderPatchToWav({ patch, catalog, durationSec = 4, sampleRate = 48000, bitDepth = 16, midiEvents = [], loadWasm = defaultLoadWasm, wasmUrl, instantiate = instantiateAbdm } = {}) {
  const totalFrames = Math.max(1, Math.floor(Number(durationSec) * Number(sampleRate)));
  const sr = Math.max(8000, Number(sampleRate) || 48000);
  const binary = await loadWasm(wasmUrl);
  let engine = null; let inL = 0, inR = 0, outL = 0, outR = 0;
  const left = new Float32Array(totalFrames); const right = new Float32Array(totalFrames);
  try {
    engine = await instantiate(binary, sr);
    const { wasm } = engine;
    inL = wasm.malloc(BLOCK * 4); inR = wasm.malloc(BLOCK * 4); outL = wasm.malloc(BLOCK * 4); outR = wasm.malloc(BLOCK * 4);
    const payload = buildSyncGraphPayload({ modules: patch?.rack?.modules ?? [], cables: patch?.cables ?? [], specsById: catalog, keyRegistry: createInstanceKeyRegistry(), includeNormalled: true });
    syncGraph(wasm, payload);
    wasm.abdm_set_transport?.(Number(patch?.meta?.bpm ?? 120), 1);
    const events = [...(midiEvents || [])].sort((a, b) => (a.frame | 0) - (b.frame | 0));
    let evIdx = 0; let peak = 0;
    for (let frame = 0; frame < totalFrames; frame += BLOCK) {
      const n = Math.min(BLOCK, totalFrames - frame); const blockEnd = frame + n;
      while (evIdx < events.length && (events[evIdx].frame | 0) < blockEnd) {
        const ev = events[evIdx++]; if (ev.type === 'noteOff') wasm.abdm_note_off?.(ev.note | 0); else wasm.abdm_note_on?.(ev.note | 0, Number(ev.velocity ?? 0.85));
      }
      if (engine.heapF32.buffer !== wasm.memory.buffer) engine.refresh();
      engine.heapF32.fill(0, inL >> 2, (inL >> 2) + n); engine.heapF32.fill(0, inR >> 2, (inR >> 2) + n);
      wasm.abdm_process_audio(inL, inR, outL, outR, n);
      if (engine.heapF32.buffer !== wasm.memory.buffer) engine.refresh();
      const lOff = outL >> 2; const rOff = outR >> 2;
      left.set(engine.heapF32.subarray(lOff, lOff + n), frame); right.set(engine.heapF32.subarray(rOff, rOff + n), frame);
      for (let i = 0; i < n; i++) { const al = Math.abs(left[frame + i]); const ar = Math.abs(right[frame + i]); if (al > peak) peak = al; if (ar > peak) peak = ar; }
    }
    while (evIdx < events.length) { const ev = events[evIdx++]; if (ev.type === 'noteOff') wasm.abdm_note_off?.(ev.note | 0); else wasm.abdm_note_on?.(ev.note | 0, Number(ev.velocity ?? 0.85)); }
    const wavBuffer = encodeWav({ channels: [left, right], sampleRate: sr, bitDepth: bitDepth === 32 ? 32 : 16 });
    const peakDb = peak > 0 ? 20 * Math.log10(peak) : -Infinity;
    return { wavBuffer, peakDb, frames: totalFrames, sampleRate: sr, bitDepth: bitDepth === 32 ? 32 : 16 };
  } finally {
    try { if (engine?.wasm) { if (inL) engine.wasm.free?.(inL); if (inR) engine.wasm.free?.(inR); if (outL) engine.wasm.free?.(outL); if (outR) engine.wasm.free?.(outR); engine.wasm.abdm_all_notes_off?.(); } } catch { /* noop */ }
  }
}
