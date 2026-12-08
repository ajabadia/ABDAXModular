import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeWav, decodeWavHeaderAndSamples } from '../WebUI/src/io/wavCodec.mjs';

const approxArr = (a, b, eps = 1e-4) => {
  assert.equal(a.length, b.length, `length ${a.length} != ${b.length}`);
  for (let i = 0; i < a.length; i += 1) {
    assert.ok(Math.abs(a[i] - b[i]) <= eps, `idx ${i}: ${a[i]} != ${b[i]} (eps ${eps})`);
  }
};

const makeSine = (n, freq, sr) => {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) out[i] = Math.sin((2 * Math.PI * freq * i) / sr);
  return out;
};

test('round-trip mono 16-bit PCM', () => {
  const src = makeSine(256, 440, 48000);
  const buf = encodeWav({ channels: [src], sampleRate: 48000, bitDepth: 16 });
  const dec = decodeWavHeaderAndSamples(buf);
  assert.equal(dec.sampleRate, 48000);
  assert.equal(dec.numChannels, 1);
  assert.equal(dec.bitDepth, 16);
  approxArr(dec.channels[0], src, 2e-4); // 16-bit quantization tolerance
});

test('round-trip stereo 16-bit PCM', () => {
  const l = makeSine(128, 220, 44100);
  const r = makeSine(128, 330, 44100);
  const dec = decodeWavHeaderAndSamples(encodeWav({ channels: [l, r], sampleRate: 44100, bitDepth: 16 }));
  assert.equal(dec.sampleRate, 44100);
  assert.equal(dec.numChannels, 2);
  assert.equal(dec.bitDepth, 16);
  approxArr(dec.channels[0], l, 2e-4);
  approxArr(dec.channels[1], r, 2e-4);
});

test('round-trip mono 32-bit float', () => {
  const src = Float32Array.from([0, 0.1, -0.25, 0.999, -0.999, 0.5, -0.5, 1, -1]);
  const dec = decodeWavHeaderAndSamples(encodeWav({ channels: [src], sampleRate: 96000, bitDepth: 32 }));
  assert.equal(dec.sampleRate, 96000);
  assert.equal(dec.numChannels, 1);
  assert.equal(dec.bitDepth, 32);
  approxArr(dec.channels[0], src, 1e-6);
});

test('round-trip stereo 32-bit float preserves sampleRate/channels/precision', () => {
  const l = makeSine(64, 100, 48000);
  const r = makeSine(64, 200, 48000);
  const dec = decodeWavHeaderAndSamples(encodeWav({ channels: [l, r], sampleRate: 48000, bitDepth: 32 }));
  assert.equal(dec.numChannels, 2);
  approxArr(dec.channels[0], l, 1e-6);
  approxArr(dec.channels[1], r, 1e-6);
});

test('decodifica tolerando chunk extra JUNK/LIST antes de data', () => {
  const src = Float32Array.from([0.25, -0.25, 0.5, -0.5]);
  const base = new Uint8Array(encodeWav({ channels: [src], sampleRate: 22050, bitDepth: 16 }));
  // Insert a JUNK chunk (8 bytes header + 4 bytes payload) after the fmt chunk (ends at 36)
  // base layout: 0..11 RIFF header, 12..35 fmt chunk (8+16), 36..43 data header, 44.. data
  const junk = new Uint8Array(12);
  junk.set([0x4a, 0x55, 0x4e, 0x4b], 0); // 'JUNK'
  new DataView(junk.buffer).setUint32(4, 4, true); // size 4
  junk.set([0, 0, 0, 0], 8);
  const out = new Uint8Array(base.length + junk.length);
  out.set(base.slice(0, 36), 0);
  out.set(junk, 36);
  out.set(base.slice(36), 36 + junk.length);
  // fix RIFF size
  new DataView(out.buffer).setUint32(4, out.length - 8, true);
  const dec = decodeWavHeaderAndSamples(out.buffer);
  assert.equal(dec.sampleRate, 22050);
  assert.equal(dec.numChannels, 1);
  approxArr(dec.channels[0], src, 2e-4);
});

test('rechaza buffers truncados o sin cabecera RIFF/WAVE', () => {
  assert.throws(() => decodeWavHeaderAndSamples(new ArrayBuffer(10)), /too small/);
  const bad = new Uint8Array(44);
  bad.set([0x4e, 0x4f, 0x50, 0x45], 0); // 'NOPE'
  bad.set([0x57, 0x41, 0x56, 0x45], 8); // 'WAVE'
  assert.throws(() => decodeWavHeaderAndSamples(bad.buffer), /RIFF\/WAVE/);
  const noWave = new Uint8Array(44);
  noWave.set([0x52, 0x49, 0x46, 0x46], 0); // 'RIFF'
  noWave.set([0x4e, 0x4f, 0x50, 0x45], 8); // 'NOPE'
  assert.throws(() => decodeWavHeaderAndSamples(noWave.buffer), /RIFF\/WAVE/);
  // missing fmt/data (header only, no fmt/data chunks)
  const onlyHeader = new Uint8Array(12);
  onlyHeader.set([0x52,0x49,0x46,0x46, 4,0,0,0, 0x57,0x41,0x56,0x45]);
  assert.throws(() => decodeWavHeaderAndSamples(onlyHeader.buffer), /missing fmt chunk|too small/);
});
