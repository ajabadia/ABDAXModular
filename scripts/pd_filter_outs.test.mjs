// Objetos Pd con mas de una salida o con variantes de modulo: vcf~, rev3~ y tabread~.
// vcf~ saca bandpass (#0) y lowpass (#1): con la salida 1 se importa como multimode_svf.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { exportPatchText, parseAndValidateAbdmod, serializeAbdmod } from '../WebUI/src/io/patchSerializer.mjs';
import { PD_ALIASES, PD_MULTI_OUT, pdOutPort } from '../WebUI/src/io/pdTables.mjs';

const catalog = new Map(fs.readdirSync(path.resolve('specs/modules'))
  .filter((f) => f.endsWith('.module.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.resolve('specs/modules', f), 'utf8')))
  .map((spec) => [spec.id, spec]));
const canvas = (...lines) => ['#N canvas 0 0 600 400 12;', ...lines].join('\n');
const ids = (res) => res.patch.rack.modules.map((m) => m.moduleId);

test('vcf~ sin la salida 1 sigue siendo vcf y emitPd no cambia', () => {
  const patch = serializeAbdmod({
    metadata: { name: 'Vcf roundtrip' },
    modules: [{ instanceId: 'f1', moduleId: 'vcf' }],
    cables: [],
  });
  const pd = exportPatchText({ patch, catalog, format: 'pd' });
  assert.match(pd.text, /#X obj \d+ \d+ vcf~;/);
  assert.deepEqual(ids(importPdToAbdmod(pd.text, catalog)), ['vcf']);
  assert.equal(PD_ALIASES['vcf~'], 'vcf');
});

test('vcf~ con la salida 1 entra como multimode_svf con bandpass y lowpass', () => {
  const res = importPdToAbdmod(canvas(
    '#X obj 20 20 osc~ 440;',
    '#X obj 20 60 vcf~ 800 2;',
    '#X obj 140 20 dac~;',
    '#X obj 140 80 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
    '#X connect 1 1 3 0;',
  ), catalog);
  assert.deepEqual(ids(res), ['vco', 'multimode_svf', 'audio_out', 'audio_out']);
  assert.deepEqual(res.patch.cables.map((c) => `${c.from.port}>${c.to.port}`), ['out>in', 'out_bp>in_l', 'out_lp>in_l']);
  assert.deepEqual(res.unsupportedObjects, []);
  assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true);
  // El orden de Pd manda: outlet 0 = bandpass, outlet 1 = lowpass.
  assert.deepEqual(PD_MULTI_OUT['vcf~'].out, ['out_bp', 'out_lp']);
  assert.equal(pdOutPort('vcf~', 'multimode_svf', 1), 'out_lp');
  assert.equal(pdOutPort('vcf~', 'vcf', 1), undefined, 'vcf tiene una sola salida');
});

test('rev3~ entra en reverb_fdn; sus canales 3 y 4 quedan como hueco declarado', () => {
  const res = importPdToAbdmod(canvas(
    '#X obj 20 20 osc~ 440;',
    '#X obj 20 60 rev3~ 100 90 3000 20;',
    '#X obj 160 20 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 1 2 0;',
  ), catalog);
  assert.deepEqual(ids(res), ['vco', 'reverb_fdn', 'audio_out']);
  assert.deepEqual(res.patch.cables.map((c) => `${c.from.port}>${c.to.port}`), ['out>in_l', 'out_r>in_l']);
  assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true);
});

test('tabread~ encaja por indice con sample_player como tabread4~', () => {
  const res = importPdToAbdmod(canvas(
    '#X obj 20 20 osc~ 440;',
    '#X obj 120 20 tabread~ tabla;',
    '#X obj 220 20 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
  ), catalog);
  assert.deepEqual(ids(res), ['vco', 'sample_player', 'audio_out']);
  assert.deepEqual(res.patch.cables.map((c) => `${c.from.port}>${c.to.port}`), ['out>trig', 'out>in_l']);
  assert.deepEqual(res.unsupportedObjects, []);
  assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true);
});
