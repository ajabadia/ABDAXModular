import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePdTextFlattened } from '../WebUI/src/io/pdImporter.mjs';

const canvas = (...lines) => `${['#N canvas 0 0 500 400 root 0;', ...lines].join('\n')}\n`;

test('un subpatch anidado cuyo padre queda fuera tampoco se aplana', () => {
  const pd = canvas(
    '#X obj 20 20 osc~ 440;',
    '#N canvas 100 100 300 200 outer 0;',
    '#N canvas 10 10 200 150 inner 0;',
    '#X obj 10 10 *~ 0.5;',
    '#X restore 10 10 pd inner;',
    '#X restore 100 100 pd outer;',
    '#X connect 0 0 1 0;',
  );
  const flat = parsePdTextFlattened(pd);
  assert.deepEqual(flat.objects.map((obj) => obj.type), ['osc~']);
  assert.equal(flat.flattened, 0);
  assert.deepEqual(flat.flattenSkipped, { skippedConnected: 1, skippedEmpty: 0, skippedOrphan: 1 });
  assert.deepEqual(flat.flattenGaps, [{ canvas: 'inner', objects: 1, inlets: 0, outlets: 0 }]);
});

test('el hueco conocido expone los inlets/outlets que habria que inferir', () => {
  const pd = canvas(
    '#X obj 20 20 osc~ 440;',
    '#N canvas 100 100 300 200 outer 0;',
    '#X obj 10 10 *~ 0.3;',
    '#N canvas 10 60 200 150 inner 0;',
    '#X obj 10 10 inlet~;',
    '#X obj 10 50 outlet~;',
    '#X obj 10 90 *~ 0.5;',
    '#X connect 0 0 2 0;',
    '#X connect 2 0 1 0;',
    '#X restore 10 60 pd inner;',
    '#X restore 100 100 pd outer;',
    '#X connect 0 0 1 0;',
  );
  const flat = parsePdTextFlattened(pd);
  assert.deepEqual(flat.objects.map((obj) => obj.type), ['osc~']);
  assert.deepEqual(flat.flattenSkipped, { skippedConnected: 1, skippedEmpty: 0, skippedOrphan: 1 });
  assert.deepEqual(flat.flattenGaps, [{ canvas: 'inner', objects: 3, inlets: 1, outlets: 1 }]);
});

test('el subpatch de primer nivel sin cable si entra; el vacio no cuenta como aplanado', () => {
  const pd = canvas(
    '#X obj 20 20 osc~ 440;',
    '#N canvas 100 100 300 200 aside 0;',
    '#X restore 100 300 pd aside;',
    '#N canvas 200 100 300 200 live 0;',
    '#X obj 10 10 *~ 0.5;',
    '#X restore 200 100 pd live;',
  );
  const flat = parsePdTextFlattened(pd);
  assert.deepEqual(flat.objects.map((obj) => obj.type), ['osc~', '*~']);
  assert.equal(flat.flattened, 1);
  assert.deepEqual(flat.flattenSkipped, { skippedConnected: 0, skippedEmpty: 1, skippedOrphan: 0 });
});

test('un ancestro vacio no bloquea al nieto: se aplana igual', () => {
  const pd = canvas(
    '#N canvas 100 100 300 200 wrapper 0;',
    '#N canvas 10 10 200 150 inner 0;',
    '#X obj 10 10 *~ 0.5;',
    '#X restore 10 10 pd inner;',
    '#X restore 100 100 pd wrapper;',
  );
  const flat = parsePdTextFlattened(pd);
  assert.deepEqual(flat.objects.map((obj) => obj.type), ['*~']);
  assert.equal(flat.flattened, 1, 'el wrapper vacio se atraviesa');
  assert.deepEqual(flat.flattenSkipped, { skippedConnected: 0, skippedEmpty: 1, skippedOrphan: 0 });
});

test('un canvas vacio dentro de un subpatch aplanado no cuenta como orfugo', () => {
  const pd = canvas(
    '#N canvas 100 100 300 200 outer 0;',
    '#X obj 10 10 *~ 0.5;',
    '#N canvas 10 10 200 150 blank 0;',
    '#X restore 10 50 pd blank;',
    '#X restore 100 100 pd outer;',
  );
  const flat = parsePdTextFlattened(pd);
  assert.deepEqual(flat.objects.map((obj) => obj.type), ['*~']);
  assert.equal(flat.flattened, 1);
  assert.deepEqual(flat.flattenSkipped, { skippedConnected: 0, skippedEmpty: 1, skippedOrphan: 0 });
});
