import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod, parsePdText, parsePdTextFlattened } from '../WebUI/src/io/pdImporter.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';

const loadCatalog = () => {
  const map = new Map();
  for (const f of fs.readdirSync(path.resolve('specs/modules')).filter((x) => x.endsWith('.module.json'))) {
    const spec = JSON.parse(fs.readFileSync(path.resolve('specs/modules', f), 'utf8'));
    map.set(spec.id, spec);
  }
  return map;
};
const catalog = loadCatalog();
const canvas = (...lines) => ['#N canvas 0 0 600 400 12;', ...lines].join('\n');
const moduleIds = (patch) => patch.rack.modules.map((m) => m.moduleId);
const assertValid = (res) => assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true, 'el .abdmod debe validar');

// Subpatch anidado (nivel 2) con un osc~ y un dac~, sin conexion con su padre.
const nestedPatch = (connectToParent) => canvas(
  '#X obj 20 20 osc~ 440;',
  '#N canvas 100 100 300 200 top 0;',
  '#X obj 20 20 *~ 0.5;',
  '#N canvas 20 20 200 150 inner 0;',
  '#X obj 20 20 osc~ 220;',
  '#X obj 20 60 dac~;',
  '#X connect 0 0 1 0;',
  '#X restore 20 20 pd inner;',
  connectToParent ? '#X connect 0 0 1 0;' : '',
  '#X restore 100 100 pd top;',
);

test('parsePdText indexa comentarios, cajas y subpatches como Pd', () => {
  const pd = canvas(
    '#X text 20 10 comentario;',
    '#X msg 20 30 bang;',
    '#X floatatom 20 50 5 0 0 0 - - - 0;',
    '#X symbolatom 20 70 10 0 0 0 - - - 0;',
    '#X obj 20 90 osc~ 440;',
    '#N canvas 100 100 200 100 sub 0;',
    '#X restore 100 100 pd sub;',
    '#X obj 200 90 dac~;',
    '#X connect 4 0 6 0;',
  );
  const base = parsePdText(pd);
  assert.deepEqual(base.objects.map((obj) => obj.type), ['osc~', 'dac~']);
  assert.deepEqual(base.connects, [{ srcObj: 0, srcOut: 0, dstObj: 1, dstIn: 0 }]);
});

test('un comentario delante de osc~ -> dac~ no desplaza #X connect', () => {
  const pd = canvas(
    '#X text 20 10 comentario;',
    '#X obj 20 40 osc~ 440;',
    '#X obj 20 80 dac~;',
    '#X connect 1 0 2 0;',
  );
  const parsed = parsePdText(pd);
  assert.deepEqual(parsed.objects.map((obj) => obj.type), ['osc~', 'dac~']);
  assert.deepEqual(parsed.connects, [{ srcObj: 0, srcOut: 0, dstObj: 1, dstIn: 0 }]);

  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(moduleIds(res.patch), ['vco', 'audio_out']);
  assert.deepEqual(res.patch.cables.map((c) => `${c.from.instance}.${c.from.port}>${c.to.instance}.${c.to.port}`),
    ['vco_1.out>audio_out_1.in_l']);
  assertValid(res);
});

test('parsePdText conserva su contrato y no aplana subpatches', () => {
  const base = parsePdText(nestedPatch(false));
  assert.deepEqual(base.objects.map((obj) => obj.type), ['osc~']);
  assert.equal(Object.hasOwn(base.objects[0], 'canvas'), false);
  assert.deepEqual(base.connects, []);
});

test('parsePdTextFlattened aplana un subpatch anidado sin cables al padre', () => {
  const pd = nestedPatch(false);
  const flat = parsePdTextFlattened(pd);
  assert.deepEqual(flat.objects.map((obj) => [obj.type, obj.x, obj.y]), [
    ['osc~', 20, 20], ['*~', 120, 120], ['osc~', 140, 140], ['dac~', 140, 180],
  ]);
  assert.equal(flat.connects.length, 1);
  assert.equal(flat.flattened, 2);
  assert.equal(Object.hasOwn(flat.objects[0], 'canvas'), false);

  const base = importPdToAbdmod(pd, catalog, { flatten: false });
  assert.deepEqual(moduleIds(base.patch), ['vco']);
  assert.equal(base.patch.cables.length, 0);

  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(moduleIds(res.patch), ['vco', 'vca', 'vco', 'audio_out']);
  assert.equal(res.patch.cables.length, 1);
  assert.deepEqual(res.patch.cables.map((c) => `${c.from.instance}.${c.from.port}>${c.to.instance}.${c.to.port}`),
    ['vco_2.out>audio_out_1.in_l']);
  const anchors = res.patch.rack.modules.map((m) => `${m.row}:${m.hpPos}`);
  assert.equal(new Set(anchors).size, anchors.length);
  assert.deepEqual(res.warnings, []);
  assertValid(res);
});

test('parsePdTextFlattened deja fuera un subpatch anidado conectado al padre', () => {
  const pd = nestedPatch(true);
  const flat = parsePdTextFlattened(pd);
  assert.deepEqual(flat.objects.map((obj) => obj.type), ['osc~', '*~']);
  assert.equal(flat.flattened, 1);
  assert.deepEqual(flat.connects, []);

  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(moduleIds(res.patch), ['vco', 'vca']);
  assert.deepEqual(res.patch.cables, []);
  assertValid(res);
});

test('parsePdTextFlattened indexa comentarios y msg dentro de un subpatch', () => {
  const pd = canvas(
    '#N canvas 100 100 300 200 sub 0;',
    '#X text 10 10 comentario interno;',
    '#X msg 10 30 bang;',
    '#X obj 10 50 *~ 0.5;',
    '#X obj 10 90 dac~;',
    '#X connect 2 0 3 0;',
    '#X restore 100 100 pd sub;',
  );
  const flat = parsePdTextFlattened(pd);
  assert.deepEqual(flat.objects.map((obj) => obj.type), ['*~', 'dac~']);
  assert.deepEqual(flat.connects, [{ srcObj: 0, srcOut: 0, dstObj: 1, dstIn: 0 }]);
  assert.equal(flat.flattened, 1);

  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(moduleIds(res.patch), ['vca', 'audio_out']);
  assert.deepEqual(res.warnings, []);
  assertValid(res);
});

test('un subpatch aplanado con inlet/outlet de control no inventa puentes', () => {
  const pd = canvas(
    '#N canvas 100 100 300 200 sub 0;',
    '#X obj 10 10 inlet;',
    '#X obj 10 40 *~ 0.5;',
    '#X obj 10 70 outlet;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
    '#X restore 100 100 pd sub;',
  );
  const flat = parsePdTextFlattened(pd);
  assert.deepEqual(flat.objects.map((obj) => obj.type), ['inlet', '*~', 'outlet']);
  assert.deepEqual(flat.connects, [
    { srcObj: 0, srcOut: 0, dstObj: 1, dstIn: 0 },
    { srcObj: 1, srcOut: 0, dstObj: 2, dstIn: 0 },
  ]);

  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(moduleIds(res.patch), ['vca']);
  assert.deepEqual(res.patch.cables, []);
  assert.deepEqual(res.warnings, []);
  assertValid(res);
});

test('un subpatch con inlet/outlet conectado al padre se aplana y recablea al padre', () => {
  const pd = canvas(
    '#X obj 20 20 osc~ 440;',
    '#N canvas 100 100 300 200 sub 0;',
    '#X obj 10 10 inlet;',
    '#X obj 10 40 *~ 0.5;',
    '#X obj 10 70 outlet;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
    '#X restore 100 100 pd sub;',
    '#X connect 0 0 1 0;',
  );
  const flat = parsePdTextFlattened(pd);
  assert.deepEqual(flat.objects.map((obj) => obj.type), ['osc~', '*~']);
  assert.equal(flat.flattened, 1);
  assert.deepEqual(flat.connects, [{ srcObj: 0, srcOut: 0, dstObj: 1, dstIn: 0 }]);

  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(moduleIds(res.patch), ['vco', 'vca']);
  assert.deepEqual(res.patch.cables.map((c) => `${c.from.instance}.${c.from.port}>${c.to.instance}.${c.to.port}`),
    ['vco_1.out>vca_1.in']);
  assert.deepEqual(res.warnings, []);
  assertValid(res);
});

test('parsePdTextFlattened excluye un subpatch conectado directamente al canvas raiz', () => {
  const pd = canvas(
    '#X obj 20 20 osc~ 440;',
    '#N canvas 100 100 300 200 sub 0;',
    '#X obj 20 20 *~ 0.5;',
    '#X restore 100 100 pd sub;',
    '#X connect 0 0 1 0;',
  );
  const flat = parsePdTextFlattened(pd);
  assert.deepEqual(flat.objects.map((obj) => obj.type), ['osc~']);
  assert.equal(flat.flattened, 0);
  assert.deepEqual(flat.connects, []);
  assertValid(importPdToAbdmod(pd, catalog));
});
