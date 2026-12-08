import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCatalog, resolveExport } from './export/resolveExportGraph.mjs';
import { emitAxp } from '../WebUI/src/io/emitAxp.mjs';
import { importAxpToAbdmod } from '../WebUI/src/io/axpImporter.mjs';
import { parseAndValidateAbdmod, serializeAbdmod } from '../WebUI/src/io/patchSerializer.mjs';
import { ABD_CUSTOM_AXO_PACK } from '../WebUI/src/io/abdCustomPack.gen.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = loadCatalog(path.join(root, 'specs', 'modules'));
const readPatch = (slug) => JSON.parse(fs.readFileSync(path.join(root, 'specs', 'fixtures', `${slug}.abdmod`), 'utf8'));
const PORTABLE_FIXTURES = ['classic_mono_bass', 'pwm_acid_lead', 'lfo_sweep_pad', 'fm_metallic_perc', 'supersaw_trance_pad'];
const WAVE_MODULES = ['gate_delay', 'lfsr_burst', 'notch_filter', 'pink_noise', 'sine_harmonics', 'burst_gate', 'gate_decoder', 'delta', 'slew_limiter', 'step_counter', 'lfsr_seq'];

const endpoints = (modules, cables) => {
  const at = new Map(modules.map((module, index) => [module.instanceId, index]));
  return cables
    .map((cable) => `${at.get(cable.from.instance)}.${cable.from.port}>${at.get(cable.to.instance)}.${cable.to.port}`)
    .sort();
};
// Solo los cables que el .axp puede representar: ambos extremos existen en su portMap.
const representable = (graph) => graph.cables.filter((cable) => {
  const source = graph.modules.find((module) => module.instanceId === cable.from.instance);
  const dest = graph.modules.find((module) => module.instanceId === cable.to.instance);
  return source?.axoloti?.portMap?.[cable.from.port] && dest?.axoloti?.portMap?.[cable.to.port];
});
const close = (actual, expected, tolerance = 0.02) => (
  Math.abs(actual - expected) <= Math.max(1e-3, Math.abs(expected) * tolerance)
);

test('round-trip .abdmod -> .axp -> .abdmod sobre los 5 fixtures portables', () => {
  for (const slug of PORTABLE_FIXTURES) {
    const patch = readPatch(slug);
    const graph = resolveExport({ catalog, patch });
    assert.notEqual(graph.status, 'desktop_only', `${slug} ya no es portable`);

    const warnings = [];
    const xml = emitAxp(graph, warnings, { axpProfile: 'stock' });
    const res = importAxpToAbdmod(xml, catalog);

    assert.deepEqual(res.unsupportedObjects, [], `${slug}: objetos sin mapear`);
    assert.deepEqual(res.warnings, [], `${slug}: cables sin puerto equivalente`);
    assert.deepEqual(
      res.patch.rack.modules.map((module) => [module.instanceId, module.moduleId]),
      graph.modules.map((module) => [module.instanceId, module.moduleId]),
      `${slug}: modulos o instancias alterados`,
    );

    const expected = representable(graph);
    assert.deepEqual(
      endpoints(res.patch.rack.modules, res.patch.cables),
      endpoints(graph.modules, expected),
      `${slug}: conexiones alteradas`,
    );
    const dropped = warnings.filter((warning) => warning.includes('sin equivalente Axoloti')).length;
    assert.equal(dropped, graph.cables.length - expected.length, `${slug}: avisos de cable inesperados`);

    const checked = parseAndValidateAbdmod(res.patch, catalog);
    assert.equal(checked.ok, true, `${slug} invalido: ${checked.errors?.join('; ')}`);
  }
});

test('round-trip del pad trance conserva ADSR, mezcla y modulacion del BBD', () => {
  const patch = readPatch('supersaw_trance_pad');
  const graph = resolveExport({ catalog, patch });
  const res = importAxpToAbdmod(emitAxp(graph, []), catalog);
  const adsr = res.patch.rack.modules.find((module) => module.moduleId === 'adsr');
  assert.ok(close(adsr.params.attack, 0.45) && close(adsr.params.decay, 0.35), 'ADSR alterado');
  assert.ok(close(adsr.params.release, 0.6) && close(adsr.params.sustain, 0.7), 'ADSR alterado');
  const bbd = res.patch.rack.modules.find((module) => module.moduleId === 'bbd_delay_mn3207');
  assert.equal(bbd.params.mix, 0.35);
  assert.equal(bbd.params.feedback, 0.3);
});

test('los cuatro CV de etapa del adsr salen como inlets a/d/s/r y vuelven', () => {
  const ports = ['attack_cv', 'decay_cv', 'sustain_cv', 'release_cv'];
  const mod = (instanceId, moduleId, params, hpPos) => ({ instanceId, moduleId, row: 0, hpPos, params });
  const rack = { modules: [mod('lfo1', 'lfo', { rate: 2 }, 0), mod('env1', 'adsr', { attack: 0.1, decay: 0.2, sustain: 0.5, release: 0.3 }, 8), mod('vca1', 'vca', { gain: 0.8 }, 16)] };
  const cables = [...ports.map((port, i) => ({ id: `c${i}`, from: { instance: 'lfo1', port: 'out' }, to: { instance: 'env1', port } })),
    { id: 'amp', from: { instance: 'env1', port: 'env_out' }, to: { instance: 'vca1', port: 'cv' } }];
  const graph = resolveExport({ catalog, patch: { rack, cables } }), warnings = [];
  const xml = emitAxp(graph, warnings), res = importAxpToAbdmod(xml, catalog);
  assert.match(xml, /type="env\/adsr m"/);
  for (const inlet of ['a', 'd', 's', 'r']) assert.match(xml, new RegExp(`<dest obj="env1" inlet="${inlet}"/>`));
  assert.deepEqual([...warnings, ...res.unsupportedObjects, ...res.warnings], []);
  assert.deepEqual(endpoints(res.patch.rack.modules, res.patch.cables), endpoints(graph.modules, graph.cables));
});

test('los 18 objetos abdsynths/* del pack custom reimportan a su modulo', () => {
  for (const [id, pack] of Object.entries(ABD_CUSTOM_AXO_PACK)) {
    assert.ok(catalog.has(id), `el pack referencia ${id}, ausente del catalogo`);
    const patch = serializeAbdmod({ metadata: { name: id }, modules: [{ instanceId: 'm', moduleId: id, params: {} }], cables: [] });
    const graph = resolveExport({ catalog, patch });
    const warnings = [];
    const xml = emitAxp(graph, warnings, { axpProfile: 'abd_custom' });
    assert.ok(xml.includes(`type="${pack.object}"`), `${id}: no emite ${pack.object}`);
    const res = importAxpToAbdmod(xml, catalog);
    assert.deepEqual(res.unsupportedObjects, [], `${id}: objeto custom sin soporte`);
    assert.equal(res.patch.rack.modules[0]?.moduleId, id, `${id}: reimporta otro modulo`);
  }
});

test('modulos de las oleadas 15-17 vuelven con su identidad y sus conexiones', () => {
  for (const id of WAVE_MODULES) {
    assert.ok(catalog.has(id), `${id}: no esta en el catalogo`);
    const patch = serializeAbdmod({ metadata: { name: id }, modules: [{ instanceId: 'm', moduleId: id, params: {} }], cables: [] });
    const graph = resolveExport({ catalog, patch });
    const xml = emitAxp(graph, [], { axpProfile: 'stock' });
    assert.ok(xml.includes('name="m"'), `${id}: no se emitio`);
    const res = importAxpToAbdmod(xml, catalog);
    assert.deepEqual(res.unsupportedObjects, [], `${id}: sin soporte`);
    assert.equal(res.patch.rack.modules[0]?.moduleId, id, `${id}: reimporta otro modulo`);
  }

  for (const id of ['notch_filter', 'delta', 'slew_limiter']) {
    const patch = serializeAbdmod({
      metadata: { name: `${id} chain` },
      modules: [
        { instanceId: 'src', moduleId: 'vco', params: {} },
        { instanceId: 'm', moduleId: id, params: {} },
        { instanceId: 'dst', moduleId: 'audio_out', params: {} },
      ],
      cables: [
        { id: 'c1', from: { instance: 'src', port: 'out' }, to: { instance: 'm', port: 'in' } },
        { id: 'c2', from: { instance: 'm', port: 'out' }, to: { instance: 'dst', port: 'in_l' } },
      ],
    });
    const graph = resolveExport({ catalog, patch });
    const res = importAxpToAbdmod(emitAxp(graph, []), catalog);
    assert.deepEqual(
      endpoints(res.patch.rack.modules, res.patch.cables),
      endpoints(graph.modules, graph.cables),
      `${id}: la cadena vco -> ${id} -> audio_out no vuelve`,
    );
    assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true, `${id}: cadena invalida`);
  }
});

test('round-trip .axp de los cinco fixtures showcase', () => {
  for (const slug of ['additive_organ_bell', 'sync_duet_lead', 'generative_lfsr_perc', 'ambient_pink_notch', 'polyrhythm_counter_seq']) {
    const patch = readPatch(slug);
    const graph = resolveExport({ catalog, patch });
    assert.notEqual(graph.status, 'desktop_only', `${slug} ya no es portable`);
    const warnings = [];
    const res = importAxpToAbdmod(emitAxp(graph, warnings, { axpProfile: 'stock' }), catalog);
    assert.deepEqual(res.unsupportedObjects, [], `${slug}: objetos sin mapear`);
    assert.deepEqual(res.warnings, [], `${slug}: cables sin puerto equivalente`);
    assert.deepEqual(
      res.patch.rack.modules.map((module) => [module.instanceId, module.moduleId]),
      graph.modules.map((module) => [module.instanceId, module.moduleId]),
      `${slug}: modulos o instancias alterados`,
    );
    const expected = representable(graph);
    assert.deepEqual(
      endpoints(res.patch.rack.modules, res.patch.cables),
      endpoints(graph.modules, expected),
      `${slug}: conexiones alteradas`,
    );
    const dropped = warnings.filter((warning) => warning.includes('sin equivalente Axoloti')).length;
    assert.equal(dropped, graph.cables.length - expected.length, `${slug}: avisos de cable inesperados`);
    assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true, `${slug}: invalido`);
  }
  const additive = importAxpToAbdmod(emitAxp(resolveExport({ catalog, patch: readPatch('additive_organ_bell') }), []), catalog);
  const env = additive.patch.rack.modules.find((module) => module.moduleId === 'loop_env');
  assert.ok(close(env.params.attack, 0.004) && close(env.params.decay, 1.8) && close(env.params.release, 2.4), 'loop_env alterado');
  const eq = additive.patch.rack.modules.find((module) => module.moduleId === 'graphic_eq');
  assert.deepEqual(eq.params, readPatch('additive_organ_bell').rack.modules.find((module) => module.moduleId === 'graphic_eq').params, 'EQ alterada');
  const sync = importAxpToAbdmod(emitAxp(resolveExport({ catalog, patch: readPatch('sync_duet_lead') }), []), catalog);
  const bbd = sync.patch.rack.modules.find((module) => module.moduleId === 'bbd_delay_mn3207');
  assert.ok(close(bbd.params.mix, 0.28) && close(bbd.params.feedback, 0.32), 'BBD alterado');
});

test('los tipos int32, spinner, gain, ratio y tiempos se deshacen al importar', () => {
  const patch = serializeAbdmod({
    metadata: { name: 'Tipos de parametro' },
    modules: [
      { instanceId: 'eq', moduleId: 'graphic_eq', params: { low: -3, low_mid: 3, mid: 0, high_mid: -6, high: 6 } },
      { instanceId: 'ap', moduleId: 'allpass_section', params: { g: 0.5, delay: 20 } },
      { instanceId: 'mx', moduleId: 'mixer_8', params: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`gain_${i + 1}`, (i + 1) / 16])) },
      { instanceId: 'env', moduleId: 'adsr', params: { attack: 0.02, decay: 0.3, sustain: 0.7, release: 0.4 } },
    ],
    cables: [],
  });
  const graph = resolveExport({ catalog, patch });
  const res = importAxpToAbdmod(emitAxp(graph, []), catalog);
  const byId = new Map(res.patch.rack.modules.map((module) => [module.instanceId, module]));
  assert.deepEqual(byId.get('eq').params, { low: -3, low_mid: 3, mid: 0, high_mid: -6, high: 6 }, 'int32 alterado');
  assert.equal(byId.get('ap').params.g, 0.5, 'frac32.s.map.ratio alterado');
  assert.equal(byId.get('ap').params.delay, 20, 'spinner alterado');
  for (const [key, value] of Object.entries(byId.get('mx').params)) {
    assert.ok(close(value, Number(key.split('_')[1]) / 16, 0.001), `frac32.u.map.gain ${key}: ${value}`);
  }
  for (const key of ['attack', 'decay', 'sustain', 'release']) {
    assert.ok(close(byId.get('env').params[key], patch.rack.modules.find((m) => m.instanceId === 'env').params[key]), `tiempo ${key} alterado`);
  }
});
