import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiveRecorder } from '../WebUI/src/io/liveRecorder.mjs';
import { decodeWavHeaderAndSamples } from '../WebUI/src/io/wavCodec.mjs';

const close = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

test('acumula bloques estereo y genera WAV decodificable', () => {
  const rec = createLiveRecorder({ sampleRate: 4, maxSeconds: 4 });
  rec.push([new Float32Array([0, 0.5]), new Float32Array([1, -1])]);
  rec.push([new Float32Array([1, 0.25]), new Float32Array([0, -0.5])]);
  assert.equal(rec.frames, 4);
  const out = rec.stop();
  assert.equal(out.frames, 4); assert.equal(out.sampleRate, 4);
  assert.ok(out.wavBuffer instanceof ArrayBuffer);
  const wav = decodeWavHeaderAndSamples(out.wavBuffer);
  assert.equal(wav.numChannels, 2); assert.equal(wav.sampleRate, 4); assert.equal(wav.channels[0].length, 4);
  [0, 0.5, 1, 0.25].forEach((v, i) => close(wav.channels[0][i], v));
  [1, -1, 0, -0.5].forEach((v, i) => close(wav.channels[1][i], v));
});

test('limite maximo, truncado final y reset', () => {
  const rec = createLiveRecorder({ sampleRate: 4, maxSeconds: 1 });
  assert.equal(rec.maxFrames, 4);
  assert.equal(rec.push([new Float32Array(3).fill(0.5), new Float32Array(3).fill(0.5)]), 3);
  assert.equal(rec.push([new Float32Array(3).fill(1), new Float32Array(3).fill(1)]), 1);
  assert.equal(rec.frames, 4); assert.equal(rec.isFull, true);
  assert.equal(rec.push([new Float32Array([1]), new Float32Array([1])]), 0);
  const out = rec.stop(); const wav = decodeWavHeaderAndSamples(out.wavBuffer);
  assert.equal(wav.channels[0].length, 4); close(wav.channels[0][3], 1); close(wav.channels[1][3], 1);
  rec.reset(); assert.equal(rec.frames, 0); assert.equal(rec.isFull, false);
  rec.push([new Float32Array([-1]), new Float32Array([-1])]);
  const afterReset = decodeWavHeaderAndSamples(rec.stop().wavBuffer);
  assert.equal(afterReset.channels[0].length, 1); close(afterReset.channels[0][0], -1); close(afterReset.channels[1][0], -1);
});

test('soporta PCM 16 y IEEE float 32', () => {
  for (const bitDepth of [16, 32]) {
    const rec = createLiveRecorder({ sampleRate: 8000, bitDepth });
    rec.push([new Float32Array([0.25, -0.25]), new Float32Array([-0.5, 0.5])]);
    const wav = decodeWavHeaderAndSamples(rec.stop().wavBuffer);
    assert.equal(wav.bitDepth, bitDepth); close(wav.channels[0][0], 0.25); close(wav.channels[1][0], -0.5);
  }
});
