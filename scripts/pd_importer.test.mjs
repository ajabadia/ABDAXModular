import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod, parsePdText, pdNameForModule, verifyPdTables } from '../WebUI/src/io/pdImporter.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';
import { emitPd } from '../WebUI/src/io/emitPd.mjs';
import { resolveExport } from '../WebUI/src/io/resolveExport.mjs';

const loadCatalog = () => {
  const dir = path.resolve('specs/modules');
  const map = new Map();
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.module.json'))) {
    const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    map.set(s.id, s);
  }
  return map;
};

test('parsePdText extrae objetos, conexiones y comentarios', () => {
  const pd = [
    '#N canvas 0 0 600 400 12;',
    '#X obj 40 40 osc~ 440;',
    '#X obj 160 40 vcf~ 800 2;',
    '#X obj 280 40 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
    '#X text 40 120 Sinte basico;',
  ].join('\n');
  const parsed = parsePdText(pd);
  assert.equal(parsed.objects.length, 3);
  assert.equal(parsed.connects.length, 2);
  assert.equal(parsed.notes, 'Sinte basico');
});

test('importPdToAbdmod mapea objetos Pd/ELSE y avisa de los desconocidos', () => {
  const catalog = loadCatalog();
  const pd = [
    '#N canvas 0 0 600 400 12;',
    '#X obj 20 20 notein;',
    '#X obj 120 20 osc~;',
    '#X obj 220 20 fold~;',
    '#X obj 320 20 mystery_ext~;',
    '#X obj 420 20 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
    '#X connect 2 0 4 0;',
  ].join('\n');
  const res = importPdToAbdmod(pd, catalog);
  assert.equal(res.mappedCount, 4);
  assert.equal(res.unsupportedObjects.length, 1);
  assert.equal(res.unsupportedObjects[0].type, 'mystery_ext~');
  assert.equal(res.patch.cables.length, 3);
  assert.deepEqual(res.patch.rack.modules.map((m) => m.moduleId), ['midi_cv', 'vco', 'wavefolder', 'audio_out']);
});

test('PD_ALIASES y PD_PORTS solo referencian modulos y puertos existentes', () => {
  assert.deepEqual(verifyPdTables(loadCatalog()), []);
});

test('importPdToAbdmod cubre los alias de oleadas recientes y valida el .abdmod', () => {
  const catalog = loadCatalog();
  const pd = [
    '#N canvas 0 0 600 400 12;',
    '#X obj 20 20 notein;',
    '#X obj 90 20 supersaw~;',
    '#X obj 170 20 else/vcf~;',
    '#X obj 250 20 pan~;',
    '#X obj 330 20 dac~;',
    '#X obj 20 80 bangdiv;',
    '#X obj 90 80 sequencer;',
    '#X obj 170 80 quad~;',
    '#X obj 250 80 plaits~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
    '#X connect 2 0 3 0;',
    '#X connect 3 0 4 0;',
    '#X connect 3 1 4 1;',
  ].join('\n');
  const res = importPdToAbdmod(pd, catalog);
  assert.equal(res.unsupportedObjects.length, 0);
  assert.deepEqual(res.patch.rack.modules.map((m) => m.moduleId), [
    'midi_cv', 'supersaw', 'multimode_svf', 'pan_cv', 'audio_out', 'clock_divider', 'step_seq_16', 'quad_sine', 'macro_osc',
  ]);
  assert.deepEqual(res.patch.cables.map((c) => `${c.from.port}>${c.to.port}`), [
    'v_oct>pitch', 'out>in', 'out_lp>in', 'left>in_l', 'right>in_r',
  ]);
  const checked = parseAndValidateAbdmod(res.patch, catalog);
  assert.equal(checked.ok, true, `Errores: ${checked.errors?.join('; ')}`);
});

test('round-trip .abdmod -> .pd -> .abdmod conserva modulos y cables del pad portable', () => {
  const catalog = loadCatalog();
  const patch = JSON.parse(fs.readFileSync(path.resolve('specs/fixtures/supersaw_trance_pad.abdmod'), 'utf8'));
  const graph = resolveExport({ catalog, patch });
  assert.equal(graph.status, 'compatible', 'el pad debe ser 100% portable');
  assert.equal(graph.modules.some((mod) => mod.exportStatus === 'desktop_only'), false);

  const warnings = [];
  const pd = emitPd(graph, warnings);
  assert.deepEqual(warnings, [], 'la emision no debe perder puertos');
  assert.equal((pd.match(/^#X obj /gm) ?? []).length, graph.modules.length);

  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(res.unsupportedObjects, []);
  assert.deepEqual(res.warnings, []);
  assert.deepEqual(res.patch.rack.modules.map((mod) => mod.moduleId), graph.modules.map((mod) => mod.moduleId));

  const endpoints = (modules, cables) => {
    const ordinal = new Map(modules.map((mod, index) => [mod.instanceId, index]));
    return cables
      .map((cable) => `${ordinal.get(cable.from.instance)}.${cable.from.port}>${ordinal.get(cable.to.instance)}.${cable.to.port}`)
      .sort();
  };
  const roundTripped = endpoints(res.patch.rack.modules, res.patch.cables);
  assert.deepEqual(roundTripped, endpoints(graph.modules, graph.cables));
  assert.ok(roundTripped.includes('5.out>6.time_cv'), 'falta la modulacion BBD del LFO');
  assert.ok(roundTripped.includes('7.left>8.in_l'), 'falta el paneo estereo');

  const checked = parseAndValidateAbdmod(res.patch, catalog);
  assert.equal(checked.ok, true, `Errores: ${checked.errors?.join('; ')}`);
});

test('pdNameForModule devuelve el alias que reimporta al mismo modulo', () => {
  const catalog = loadCatalog();
  const aliased = new Set();
  for (const spec of catalog.values()) {
    const name = pdNameForModule(spec.id, spec.export?.puredata?.object);
    if (!name) continue;
    const res = importPdToAbdmod(`#N canvas 0 0 200 100 12;\n#X obj 10 10 ${name};`, catalog);
    if (res.patch.rack.modules.length === 1) aliased.add(`${spec.id}>${res.patch.rack.modules[0].moduleId}`);
  }
  for (const id of ['supersaw', 'multimode_svf', 'quad_sine', 'schmitt_trigger', 'sync_saw', 'macro_osc', 'edrum_kick', 'pan_cv', 'quantizer', 'clock_divider', 'crossfader', 'step_seq_16', 'bbd_delay_mn3207']) {
    assert.ok(aliased.has(`${id}>${id}`), `${id} no vuelve a importarse como si mismo`);
  }
});
