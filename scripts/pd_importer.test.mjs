import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PD_PORTS, importPdToAbdmod, parsePdText, pdNameForModule, verifyPdTables } from '../WebUI/src/io/pdImporter.mjs';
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

test('PD_PORTS cubre los modulos showcase en el orden exacto del manifiesto', () => {
  const catalog = loadCatalog();
  const modules = ['midi_cv', 'sine_harmonics', 'loop_env', 'vca', 'allpass_section', 'graphic_eq', 'audio_out', 'tri_vco', 'sync_square', 'mixer_8', 'multimode_svf', 'stomp_drive', 'bbd_delay_mn3207', 'lfo_sine', 'clock_divider', 'lfsr_seq', 'gate_delay', 'edrum_kick', 'lfsr_burst', 'notch_filter', 'pink_noise', 'noise_gauss', 'quad_sine', 'pan_cv', 'step_counter', 'burst_gate', 'gate_decoder', 'slew_limiter', 'supersaw', 'adsr', 'mixer', 'lfo', 'slew_glide', 'bandpass', 'highpass', 'para_eq', 'phasor', 'env_ahd', 'gate_or', 'cv_scenes', 'window_shape', 'pm_sine', 'note_to_hz'];
  for (const id of modules) {
    const spec = catalog.get(id);
    for (const dir of ['in', 'out']) {
      const expected = spec.ports.filter((port) => port.direction === dir).map((port) => port.id);
      assert.deepEqual(PD_PORTS[id]?.[dir], expected, `${id}: orden de ${dir} distinto del manifiesto`);
    }
  }
});

test('round-trip .pd de los cinco patches showcase sin perder modulos ni cables', () => {
  const catalog = loadCatalog();
  const slugs = ['additive_organ_bell', 'sync_duet_lead', 'generative_lfsr_perc', 'ambient_pink_notch', 'polyrhythm_counter_seq'];
  const endpoints = (modules, cables) => {
    const at = new Map(modules.map((mod, index) => [mod.instanceId, index]));
    return cables.map((cable) => `${at.get(cable.from.instance)}.${cable.from.port}>${at.get(cable.to.instance)}.${cable.to.port}`).sort();
  };
  for (const slug of slugs) {
    const patch = JSON.parse(fs.readFileSync(path.resolve(`specs/fixtures/${slug}.abdmod`), 'utf8'));
    const graph = resolveExport({ catalog, patch });
    assert.equal(graph.status, 'compatible', `${slug}: no es portable`);
    const warnings = [];
    const res = importPdToAbdmod(emitPd(graph, warnings), catalog);
    assert.deepEqual(warnings, [], `${slug}: la emision perdio puertos`);
    assert.deepEqual(res.unsupportedObjects, [], `${slug}: objetos sin mapear`);
    assert.deepEqual(res.warnings, [], `${slug}: cables sin puerto equivalente`);
    assert.deepEqual(res.patch.rack.modules.map((mod) => mod.moduleId), graph.modules.map((mod) => mod.moduleId), `${slug}: modulos alterados`);
    assert.deepEqual(endpoints(res.patch.rack.modules, res.patch.cables), endpoints(graph.modules, graph.cables), `${slug}: cables alterados`);
    assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true, `${slug}: invalido`);
  }
});

test('un .pd con CR suelto separa las sentencias igual que con LF', () => {
  const lf = [
    '#N canvas 0 0 450 300 12;',
    '#X obj 40 40 osc~ 440;',
    '#X obj 160 40 dac~;',
    '#X connect 0 0 1 0;',
  ].join('\n');
  const cr = lf.replace(/\n/g, '\r');
  const parsed = parsePdText(cr);
  assert.deepEqual(parsed, parsePdText(lf));
  assert.equal(parsed.objects.length, 2);
  assert.equal(parsed.connects.length, 1);
  assert.equal(importPdToAbdmod(cr, loadCatalog()).mappedCount, 2);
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
  for (const id of ['bandpass', 'highpass', 'para_eq', 'phasor', 'env_ahd', 'gate_or', 'cv_scenes', 'window_shape', 'pm_sine', 'note_to_hz']) {
    assert.ok(aliased.has(`${id}>${id}`), `${id} (oleada 21) no vuelve a importarse como si mismo`);
  }
});
test('importPdToAbdmod extrae argumentos, alias externos (output~, -~, sig~, metro) y protege colisiones', () => {
  const catalog = loadCatalog();
  const pd = '#N canvas 0 0 600 400 12;\n#X obj 10 10 osc~ 440;\n#X obj 80 10 sig~ 0.25;\n#X obj 150 10 -~;\n#X obj 220 10 lop~ 800;\n#X obj 290 10 *~ 0.5;\n#X obj 360 10 metro 500;\n#X obj 430 10 output~;\n#X connect 0 0 2 0;\n#X connect 1 0 2 1;\n#X connect 2 0 3 0;\n#X connect 3 0 4 0;\n#X connect 4 0 6 0;\n#X connect 0 0 6 0;';
  const res = importPdToAbdmod(pd, catalog);
  assert.equal(res.unsupportedObjects.length, 0);
  const byMod = Object.fromEntries(res.patch.rack.modules.map((m) => [m.moduleId, m]));
  assert.equal(byMod.vco.params.coarse, 9); assert.equal(byMod.const_cv.params.value, 0.25); assert.equal(byMod.vcf.params.cutoff, 800);
  assert.equal(byMod.vca.params.gain, 0.5); assert.equal(byMod.clock_sync.params.bpm, 120);
  assert.ok(res.patch.cables.some((c) => c.from.port === 'diff' && c.to.port === 'in'));
  const mix = res.patch.rack.modules.find((m) => m.instanceId === 'pd_mixer_1'); assert.deepEqual([mix.params.gain_1, mix.params.master], [1, 1]); assert.equal(res.patch.cables.filter((c) => c.to.instance === 'pd_mixer_1').length, 2); assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true);
});
