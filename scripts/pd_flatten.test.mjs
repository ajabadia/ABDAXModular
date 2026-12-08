import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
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
const endpoints = (patch) => patch.cables.map((c) => `${c.from.instance}.${c.from.port}>${c.to.instance}.${c.to.port}`).sort();
const assertValid = (res) => assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true, 'el .abdmod debe validar');

test('aplana un subpatch y puentea inlet~/outlet~', () => {
  const pd = canvas(
    '#X obj 20 20 osc~ 440;',
    '#N canvas 100 100 300 200 sub 0;',
    '#X obj 20 20 inlet~;',
    '#X obj 20 60 *~ 0.5;',
    '#X obj 20 100 outlet~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
    '#X restore 100 100 pd sub;',
    '#X obj 300 20 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
  );
  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(moduleIds(res.patch), ['vco', 'vca', 'audio_out']);
  assert.deepEqual(endpoints(res.patch), ['vca_1.out>audio_out_1.in_l', 'vco_1.out>vca_1.in']);
  assert.deepEqual(res.warnings, []);
  assertValid(res);
});

test('los puentes anidados encadenan inlet y outlet', () => {
  const pd = canvas(
    '#X obj 20 20 osc~;',
    '#N canvas 10 10 200 100 outer 0;',
    '#X obj 20 20 inlet~;',
    '#N canvas 20 20 100 100 inner 0;',
    '#X obj 20 20 inlet~;',
    '#X obj 20 60 *~ 0.5;',
    '#X obj 20 100 outlet~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
    '#X restore 20 20 pd inner;',
    '#X obj 20 120 outlet~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
    '#X restore 10 10 pd outer;',
    '#X obj 300 20 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
  );
  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(moduleIds(res.patch), ['vco', 'vca', 'audio_out']);
  assert.deepEqual(endpoints(res.patch), ['vca_1.out>audio_out_1.in_l', 'vco_1.out>vca_1.in']);
  assert.deepEqual(res.warnings, []);
  assertValid(res);
});

test('los buses $0 emparejan entre canvas distintos', () => {
  const pd = canvas(
    '#N canvas 10 10 200 100 a 0;',
    '#X obj 20 20 osc~ 440;',
    '#X obj 20 60 s~ $0-bus;',
    '#X connect 0 0 1 0;',
    '#X restore 10 10 pd a;',
    '#N canvas 250 10 200 100 b 0;',
    '#X obj 20 20 r~ $0-bus;',
    '#X obj 20 60 dac~;',
    '#X connect 0 0 1 0;',
    '#X restore 250 10 pd b;',
  );
  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(moduleIds(res.patch), ['vco', 'audio_out']);
  assert.deepEqual(endpoints(res.patch), ['vco_1.out>audio_out_1.in_l']);
  assert.deepEqual(res.warnings, []);
  assertValid(res);
});
