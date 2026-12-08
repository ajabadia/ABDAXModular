import test from 'node:test';
import assert from 'node:assert/strict';
import { renderPatchToWav } from '../WebUI/src/io/offlineBounce.mjs';
import { decodeWavHeaderAndSamples } from '../WebUI/src/io/wavCodec.mjs';

const makeEngine = (calls) => {
  const mem = new ArrayBuffer(256 * 1024);
  let heapF32 = new Float32Array(mem);
  const refresh = () => { heapF32 = new Float32Array(mem); };
  let bump = 1024;
  const wasm = {
    memory: { buffer: mem },
    malloc: (n) => { const p = bump; bump += (n + 7) & ~7; return p; },
    free: () => {},
    abdm_init_engine: (sr) => calls.init.push(sr),
    abdm_reset_graph_builder: () => { calls.reset++; },
    abdm_builder_add_module: (...a) => calls.modules.push(a),
    abdm_builder_add_wire: (...a) => calls.wires.push(a),
    abdm_builder_set_midi_route: () => {},
    abdm_builder_set_midi_out_route: () => {},
    abdm_builder_commit: () => { calls.commits++; },
    abdm_set_param: (k, id, v) => calls.params.push({ k, id, v }),
    abdm_set_transport: (bpm, play) => calls.transport.push({ bpm, play }),
    abdm_note_on: (n, v) => calls.notesOn.push({ n, v }),
    abdm_note_off: (n) => calls.notesOff.push(n),
    abdm_all_notes_off: () => { calls.allNotesOff++; },
    abdm_process_audio: (_inL, _inR, outL, outR, n) => {
      refresh();
      const l = outL >> 2; const r = outR >> 2;
      for (let i = 0; i < n; i++) { heapF32[l + i] = 0.25; heapF32[r + i] = -0.25; }
    },
  };
  return { wasm, get heapF32() { return heapF32; }, refresh };
};

test('renderPatchToWav renders WAV, syncs graph and emits midi events', async () => {
  const calls = { init: [], reset: 0, modules: [], wires: [], commits: 0, params: [], transport: [], notesOn: [], notesOff: [], allNotesOff: 0 };
  const patch = { meta: { bpm: 140 }, rack: { modules: [{ instanceId: 'm1', moduleId: 'vco', params: { coarse: 0.7 } }] }, cables: [] };
  const catalog = { vco: { moduleIdEnum: 178, params: [{ id: 'coarse', min: 0, max: 1, default: 0.5 }] } };
  const res = await renderPatchToWav({
    patch, catalog, durationSec: 0.05, sampleRate: 8000, bitDepth: 16,
    midiEvents: [{ frame: 0, type: 'noteOn', note: 60, velocity: 0.8 }, { frame: 200, type: 'noteOff', note: 60 }],
    loadWasm: async () => new ArrayBuffer(8),
    instantiate: async () => makeEngine(calls),
  });
  assert.equal(res.sampleRate, 8000);
  assert.equal(res.bitDepth, 16);
  assert.equal(res.frames, 400);
  assert.equal(calls.commits, 1);
  assert.equal(calls.reset, 1);
  assert.equal(calls.modules.length, 1);
  assert.ok(calls.params.length >= 1);
  assert.deepEqual(calls.transport, [{ bpm: 140, play: 1 }]);
  assert.deepEqual(calls.notesOn, [{ n: 60, v: 0.8 }]);
  assert.deepEqual(calls.notesOff, [60]);

  const wav = decodeWavHeaderAndSamples(res.wavBuffer);
  assert.equal(wav.sampleRate, 8000);
  assert.equal(wav.channels.length, 2);
  assert.equal(wav.channels[0].length, 400);
  assert.ok(Math.abs(wav.channels[0][10] - 0.25) < 0.01);
  assert.ok(Math.abs(wav.channels[1][10] + 0.25) < 0.01);
  assert.ok(res.peakDb > -20);
});

test('renderPatchToWav supports 32-bit float WAV', async () => {
  const calls = { init: [], reset: 0, modules: [], wires: [], commits: 0, params: [], transport: [], notesOn: [], notesOff: [], allNotesOff: 0 };
  const res = await renderPatchToWav({
    patch: { rack: { modules: [] }, cables: [] }, catalog: {}, durationSec: 0.01, sampleRate: 8000, bitDepth: 32,
    loadWasm: async () => new ArrayBuffer(8), instantiate: async () => makeEngine(calls),
  });
  assert.equal(res.bitDepth, 32);
  const wav = decodeWavHeaderAndSamples(res.wavBuffer);
  assert.equal(wav.bitDepth, 32);
  assert.equal(wav.channels[0].length, 80);
});
