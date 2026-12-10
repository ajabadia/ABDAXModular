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
const body = (patch) => [patch.rack.modules, patch.cables];
const endpoints = (patch) => patch.cables
  .map((c) => `${c.from.instance}.${c.from.port}>${c.to.instance}.${c.to.port}`).sort();
const moduleIds = (patch) => patch.rack.modules.map((m) => m.moduleId);
const assertValid = (res) => assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true, 'el .abdmod debe validar');
test('GUI y directivas de Pd se silencian sin contarse como huecos', () => {
  const pd = canvas(
    '#X obj 20 20 cnv 15 100 60 empty empty empty 20 12 0 12 #e0e0e0 #404040 0;',
    '#X obj 20 50 bng 15 250 50 0 empty empty empty 17 7 0 10 #dfdfdf #000000 #000000;',
    '#X obj 20 80 tgl 15 0 empty empty empty 17 7 0 10 #dfdfdf #000000 #000000 0 1;',
    '#X obj 20 110 print;', '#X obj 20 140 loadbang;', '#X obj 20 170 declare -stdpath ./;',
    '#X obj 20 200 array 100;', '#X obj 20 230 inlet;', '#X obj 20 260 outlet;',
    '#X obj 100 260 dac~;',
  );
  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(res.unsupportedObjects, []);
  assert.deepEqual(res.ignoredObjects.map((o) => o.type),
    ['cnv', 'bng', 'tgl', 'print', 'loadbang', 'declare', 'array', 'inlet', 'outlet']);
  assert.deepEqual(res.warnings, []);
  assert.deepEqual(moduleIds(res.patch), ['audio_out']);
  assertValid(res);
});
test('comentarios, msg, atomos y subpatches no desplazan los indices de #X connect', () => {
  const pd = canvas(
    '#X text 20 10 un comentario;',
    '#X msg 20 30 bang;',
    '#X floatatom 20 50 5 0 0 0 - - - 0;',
    '#X symbolatom 20 70 10 0 0 0 - - - 0;',
    '#X obj 20 90 osc~ 440;',
    '#N canvas 100 100 200 100 sub 0;',
    '#X restore 100 100 pd sub;',
    '#X obj 200 90 dac~;',
    '#X connect 4 0 6 0;',
  );
  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(res.unsupportedObjects, []);
  assert.deepEqual(res.warnings, []);
  assert.deepEqual(moduleIds(res.patch), ['vco', 'audio_out']);
  assert.deepEqual(endpoints(res.patch), ['vco_1.out>audio_out_1.in_l']);
  assertValid(res);
});

test('[s~]/[r~] empareja por nombre sin crear modulos de bus', () => {
  const pd = canvas(
    '#X obj 20 20 osc~ 440;',
    '#X obj 120 20 s~ tone;',
    '#X obj 20 80 r~ tone;',
    '#X obj 120 80 lop~ 800;',
    '#X obj 220 80 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 2 0 3 0;',
    '#X connect 3 0 4 0;',
  );
  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(res.unsupportedObjects, []);
  assert.deepEqual(res.warnings, []);
  assert.deepEqual(moduleIds(res.patch), ['vco', 'vcf', 'audio_out']);
  assert.deepEqual(endpoints(res.patch), ['vcf_1.out>audio_out_1.in_l', 'vco_1.out>vcf_1.in']);
  assert.equal(res.mappedCount, 3, 'mappedCount solo cuenta objetos Pd mapeados');
  assertValid(res);
});

test('[throw~]/[catch~] suma varias fuentes con un mixer automatico', () => {
  const pd = canvas(
    '#X obj 20 20 osc~ 220;',
    '#X obj 120 20 throw~ bus;',
    '#X obj 20 60 sig~ 0.5;',
    '#X obj 120 60 throw~ bus;',
    '#X obj 20 120 catch~ bus;',
    '#X obj 120 120 *~ 1;',
    '#X obj 220 120 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 2 0 3 0;',
    '#X connect 4 0 5 0;',
    '#X connect 5 0 6 0;',
  );
  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(res.unsupportedObjects, []);
  assert.deepEqual(moduleIds(res.patch), ['vco', 'const_cv', 'vca', 'audio_out', 'mixer']);
  const mixer = res.patch.rack.modules.find((m) => m.instanceId === 'pd_mixer_1');
  assert.deepEqual(mixer.params, { gain_1: 1, gain_2: 1, gain_3: 1, gain_4: 1, master: 1 });
  assert.deepEqual(res.patch.cables.filter((c) => c.to.instance === 'pd_mixer_1')
    .map((c) => `${c.from.instance}.${c.from.port}>${c.to.port}`),
  ['vco_1.out>in_1', 'const_cv_1.out>in_2']);
  assert.ok(endpoints(res.patch).includes('pd_mixer_1.out>vca_1.in'));
  assertValid(res);
});

test('[s]/[r] de control se silencian y no inventan cables', () => {
  const pd = canvas(
    '#X obj 20 20 metro 500;',
    '#X obj 120 20 s clk;',
    '#X obj 20 60 r clk;',
    '#X obj 120 60 adsr~;',
    '#X connect 0 0 1 0;',
    '#X connect 2 0 3 0;',
  );
  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(res.unsupportedObjects, []);
  assert.deepEqual(res.warnings, []);
  assert.deepEqual(moduleIds(res.patch), ['clock_sync', 'adsr']);
  assert.deepEqual(res.patch.cables, []);
  assertValid(res);
});

test('varias fuentes en una misma entrada se mezclan en vez de descartarse', () => {
  const pd = canvas(
    '#X obj 20 20 osc~;',
    '#X obj 20 60 phasor~;',
    '#X obj 20 100 saw~;',
    '#X obj 120 100 lop~;',
    '#X connect 0 0 3 0;',
    '#X connect 1 0 3 0;',
    '#X connect 2 0 3 0;',
  );
  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(res.warnings, []);
  assert.deepEqual(moduleIds(res.patch), ['vco', 'vco', 'vco', 'vcf', 'mixer']);
  assert.deepEqual(res.patch.cables.map((c) => c.to.port).sort(), ['in', 'in_1', 'in_2', 'in_3']);
  assert.equal(res.patch.cables.filter((c) => c.to.instance === 'pd_mixer_1').length, 3);
  assertValid(res);
});

test('mas de cuatro fuentes encadenan mixers con IDs deterministas', () => {
  const pd = canvas(
    '#X obj 20 20 osc~;',
    '#X obj 20 60 phasor~;',
    '#X obj 20 100 saw~;',
    '#X obj 20 140 square~;',
    '#X obj 20 180 sig~ 0.5;',
    '#X obj 120 180 lop~;',
    '#X connect 0 0 5 0;',
    '#X connect 1 0 5 0;',
    '#X connect 2 0 5 0;',
    '#X connect 3 0 5 0;',
    '#X connect 4 0 5 0;',
  );
  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(moduleIds(res.patch).slice(-2), ['mixer', 'mixer']);
  const chain = res.patch.cables.filter((c) => c.to.instance === 'pd_mixer_2')
    .map((c) => `${c.from.instance}.${c.from.port}>${c.to.port}`);
  assert.deepEqual(chain.sort(), ['const_cv_1.out>in_2', 'pd_mixer_1.out>in_1']);
  assert.equal(res.patch.cables.filter((c) => c.to.instance === 'pd_mixer_1').length, 4);
  assert.ok(endpoints(res.patch).includes('pd_mixer_2.out>vcf_1.in'));
  assertValid(res);
});

test('buses sin origen o sin destino no generan cables ni avisos', () => {
  const pd = canvas(
    '#X obj 20 20 r~ lonely;',
    '#X obj 120 20 dac~;',
    '#X obj 20 60 osc~;',
    '#X obj 120 60 s~ nobody;',
    '#X connect 0 0 1 0;',
    '#X connect 2 0 3 0;',
  );
  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(res.unsupportedObjects, []);
  assert.deepEqual(res.warnings, []);
  assert.deepEqual(moduleIds(res.patch), ['audio_out', 'vco']);
  assert.deepEqual(res.patch.cables, []);
  assertValid(res);
});

test('un bus con varios receptores reparte la misma fuente y el resultado es estable', () => {
  const pd = canvas(
    '#X obj 20 20 osc~;',
    '#X obj 120 20 s~ x;',
    '#X obj 20 60 r~ x;',
    '#X obj 120 60 lop~;',
    '#X obj 20 100 r~ x;',
    '#X obj 120 100 hip~;',
    '#X connect 0 0 1 0;',
    '#X connect 2 0 3 0;',
    '#X connect 4 0 5 0;',
  );
  const first = importPdToAbdmod(pd, catalog);
  const second = importPdToAbdmod(pd, catalog);
  assert.deepEqual(endpoints(first.patch), ['vco_1.out>vcf_1.in', 'vco_1.out>vcf_2.in']);
  assert.deepEqual(body(first.patch), body(second.patch));
  assertValid(first);
});
