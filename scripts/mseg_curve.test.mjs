import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMsegNodes, evaluateMseg, sampleMsegTable } from '../WebUI/src/ui/msegCurve.mjs';

test('normalizeMsegNodes ordena, clampa, fija extremos 0/1 y conserva nodos interiores', () => {
  const input = [
    { x: 0.75, y: 1.4, tension: -3 }, { x: 0.2, y: -1, tension: 0.5 }, { x: 0, y: 0.3, tension: 0 }, { x: 1, y: 0.8, tension: 9 },
  ];
  const out = normalizeMsegNodes(input);
  assert.equal(out[0].x, 0); assert.equal(out[out.length - 1].x, 1); assert.equal(out[0].y, 0.3); assert.equal(out[out.length - 1].y, 0.8);
  assert.deepEqual(out.map((n) => n.x), [0, 0.2, 0.75, 1]);
  assert.equal(out[1].y, 0); assert.equal(out[1].tension, 0.5); assert.equal(out[2].y, 1); assert.equal(out[2].tension, -1); assert.equal(out[3].tension, 1);
  assert.ok(out.every((n) => n.y >= 0 && n.y <= 1 && n.tension >= -1 && n.tension <= 1));
  assert.deepEqual(normalizeMsegNodes([]).length, 2); assert.equal(normalizeMsegNodes([{ x: 0.5, y: 1, tension: 0 }])[0].x, 0);
});

test('evaluateMseg lineal con tension=0, curvatura +/- y extremos', () => {
  const linear = [{ x: 0, y: 0, tension: 0 }, { x: 1, y: 1, tension: 0 }];
  assert.equal(evaluateMseg(linear, 0), 0); assert.equal(evaluateMseg(linear, 1), 1); assert.equal(evaluateMseg(linear, 0.5), 0.5); assert.equal(evaluateMseg(linear, 0.25), 0.25);
  const positive = [{ x: 0, y: 0, tension: 1 }, { x: 1, y: 1, tension: 0 }];
  const negative = [{ x: 0, y: 0, tension: -1 }, { x: 1, y: 1, tension: 0 }];
  const midPositive = evaluateMseg(positive, 0.5), midNegative = evaluateMseg(negative, 0.5);
  assert.ok(midPositive > 0.5); assert.ok(midNegative < 0.5); assert.equal(midPositive + midNegative, 1); assert.equal(evaluateMseg(positive, 0), 0); assert.equal(evaluateMseg(positive, 1), 1);
  assert.equal(evaluateMseg(positive, -4), 0); assert.equal(evaluateMseg(positive, 4), 1); assert.equal(evaluateMseg(positive, 0.5, ), 0.75);
});

test('evaluateMseg respeta segmentos multiples, extremos planos y clamp de salida', () => {
  const nodes = [{ x: 1, y: 1, tension: 0 }, { x: 0, y: 0.2, tension: 0 }, { x: 0.5, y: 0.4, tension: 0 }];
  assert.equal(evaluateMseg(nodes, 0), 0.2); assert.equal(evaluateMseg(nodes, 1), 1); assert.ok(evaluateMseg(nodes, 0.25) >= 0 && evaluateMseg(nodes, 0.25) <= 1);
  assert.equal(evaluateMseg([{ x: 0, y: 0.3, tension: 0 }, { x: 1, y: 0.3, tension: 0 }], 0.5), 0.3);
});

test('sampleMsegTable devuelve Float32Array(size) muestreada 0..1 y por defecto 128', () => {
  const nodes = [{ x: 0, y: 0.1, tension: 0 }, { x: 1, y: 0.9, tension: 0 }];
  const table = sampleMsegTable(nodes); assert.ok(table instanceof Float32Array); assert.equal(table.length, 128); assert.ok(table.every((v) => v >= 0 && v <= 1));
  const small = sampleMsegTable(nodes, 9); assert.equal(small.length, 9); assert.ok(Math.abs(small[0] - 0.1) < 1e-6); assert.ok(Math.abs(small[4] - 0.5) < 1e-6); assert.ok(Math.abs(small[8] - 0.9) < 1e-6);
  assert.equal(sampleMsegTable(nodes, 128).length, 128); assert.equal(sampleMsegTable(nodes, 1).length, 1);
});
