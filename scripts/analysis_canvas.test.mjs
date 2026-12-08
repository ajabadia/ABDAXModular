import test from 'node:test';
import assert from 'node:assert/strict';
import { findRisingTriggerIndex, drawDualScope } from '../WebUI/src/ui/scopeLissajousCanvas.mjs';
import { computeMagnitudeDb, drawFftSpectrum } from '../WebUI/src/ui/fftSpectrumCanvas.mjs';

function makeCtx() {
  const calls = [];
  const rec = (name) => (...args) => calls.push([name, ...args]);
  return { calls, clearRect: rec('clearRect'), beginPath: rec('beginPath'), moveTo: rec('moveTo'), lineTo: rec('lineTo'), stroke: rec('stroke'), strokeStyle: '', lineWidth: 1 };
}

test('findRisingTriggerIndex encuentra flancos ascendentes estables en seno y cuadrada', () => {
  const square = new Float32Array(32); for (let i = 0; i < square.length; i += 1) square[i] = i % 16 < 8 ? -1 : 1;
  assert.equal(findRisingTriggerIndex(square), 8);
  const sine = new Float32Array(32); for (let i = 0; i < sine.length; i += 1) sine[i] = Math.sin((2 * Math.PI * i) / 32 - Math.PI / 2);
  const idx = findRisingTriggerIndex(sine); assert.ok(idx > 0 && idx < 32); assert.ok(sine[idx] >= 0.02 && sine[idx - 1] < 0.02);
  const noisy = [-1, 0.01, -0.01, 0.01, 1, 1]; assert.equal(findRisingTriggerIndex(noisy), 4); // noise dentro de hysteresis no dispara
  assert.equal(findRisingTriggerIndex([]), 0); assert.equal(findRisingTriggerIndex([-1, 1], 0, 0.02), 1);
});

test("drawDualScope modo 'dual': rejilla, chA/chB y trigger compartido", () => {
  const ctx = makeCtx(); const a = new Float32Array(32), b = new Float32Array(32);
  a[8] = 1; a[9] = 1; b[8] = 0.5; b[9] = 0.5;
  drawDualScope(ctx, { chA: a, chB: b, width: 320, height: 200, mode: 'dual', trigger: true, gain: 1 });
  assert.ok(ctx.calls.some(([n]) => n === 'clearRect')); assert.ok(ctx.calls.some(([n]) => n === 'stroke'));
  const lines = ctx.calls.filter(([n]) => n === 'lineTo').length; assert.ok(lines > 16); assert.equal(ctx.calls.filter(([n]) => n === 'beginPath').length > 16, true);
});

test("drawDualScope modo 'xy' Lissajous centrado", () => {
  const ctx = makeCtx(); const a = [1, 0, -1, 0], b = [0, 1, 0, -1];
  drawDualScope(ctx, { chA: a, chB: b, width: 200, height: 100, mode: 'xy', gain: 0.5 });
  const lastBegin = ctx.calls.map(([n]) => n).lastIndexOf('beginPath'); const tail = ctx.calls.slice(lastBegin + 1);
  const firstDataMove = tail.find(([n]) => n === 'moveTo'); assert.ok(firstDataMove);
  assert.equal(firstDataMove[1], 150); assert.equal(firstDataMove[2], 50); // chA=1,chB=0 centrado + gain
  const pts = tail.filter(([n]) => n === 'lineTo'); assert.equal(pts.length, 3);
  assert.deepEqual(pts[0].slice(1), [100, 25]); assert.deepEqual(pts[1].slice(1), [50, 50]); assert.deepEqual(pts[2].slice(1), [100, 75]);
});

test('computeMagnitudeDb FFT radix-2 Hann: pico en bin esperado, resto menor y clamp [-96,0]', () => {
  const n = 512, bin = 8, samples = new Float32Array(n);
  for (let i = 0; i < n; i += 1) samples[i] = Math.sin((2 * Math.PI * bin * i) / n);
  const mag = computeMagnitudeDb(samples, n); assert.ok(mag instanceof Float32Array); assert.equal(mag.length, n / 2);
  let peak = 0; for (let i = 1; i < mag.length; i += 1) if (mag[i] > mag[peak]) peak = i;
  assert.equal(peak, bin); assert.ok(mag[peak] <= 0.01 && mag[peak] >= -0.01, `pico ${mag[peak]}`);
  for (let i = 0; i < mag.length; i += 1) { if (i !== peak) assert.ok(mag[i] < mag[peak]); assert.ok(mag[i] >= -96 && mag[i] <= 0); }
  const silence = computeMagnitudeDb(new Float32Array(n)); assert.ok(silence.every((v) => v === -96));
});

test('drawFftSpectrum pinta rejilla dB + curva logaritmica 20 Hz - 20 kHz', () => {
  const ctx = makeCtx(); const magnitudesDb = new Float32Array(256).fill(-96); magnitudesDb[8] = -3;
  drawFftSpectrum(ctx, { magnitudesDb, width: 640, height: 240, sampleRate: 48000 });
  assert.ok(ctx.calls.some(([n]) => n === 'clearRect')); assert.ok(ctx.calls.filter(([n]) => n === 'lineTo').length > 10); assert.ok(ctx.calls.some(([n]) => n === 'stroke'));
});
