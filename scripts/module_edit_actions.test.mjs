// Acciones de edicion por modulo: init, randomize, duplicar (con y sin cables) y presets.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODULE_PRESET_FORMAT, MODULE_PRESET_VERSION, duplicateModule, duplicateModuleWithInputCables,
  initModule, loadModulePreset, moduleRandomizers, randomizeModule, saveModulePreset,
  toggleModuleBypass, toggleModulesBypass, validateModulePreset,
} from '../WebUI/src/preview/moduleEditActions.mjs';

const VCO = {
  id: 'vco',
  metadata: { rack: { hp: 10 } },
  params: {
    freq: { min: 20, max: 2000, step: 1, default: 440 },
    wave: { options: ['sine', 'saw'], default: 'sine' },
    level: { default: 0.5 },
  },
};
const VCF = { id: 'vcf', metadata: { rack: { hp: 12 } }, params: { cutoff: { min: 20, max: 12000, step: 1, default: 2000 } } };
const specs = new Map([[VCO.id, VCO], [VCF.id, VCF]]);

const moduleList = () => [
  { instanceId: 'vco_1', moduleId: 'vco', params: { freq: 100, wave: 'saw', level: 0.2 } },
  { instanceId: 'vcf_1', moduleId: 'vcf', params: { cutoff: 800 } },
];

const preset = (overrides = {}) => JSON.stringify({
  format: MODULE_PRESET_FORMAT, version: MODULE_PRESET_VERSION, moduleId: 'vco',
  params: { freq: 880, wave: 'saw' }, ...overrides,
});

test('initModule devuelve todos los parametros a su valor por defecto', () => {
  const mods = moduleList();
  const inst = initModule('vco_1', mods, specs);
  assert.ok(inst);
  assert.deepEqual(inst.params, { freq: 440, wave: 'sine', level: 0.5 });
  assert.equal(initModule('nope', mods, specs), null, 'instancia desconocida');
  assert.equal(initModule('vcf_1', mods, new Map()), null, 'spec desconocida');
});

test('randomizeModule respeta opciones, rango y paso', () => {
  const mods = moduleList();
  for (let i = 0; i < 25; i += 1) {
    assert.ok(randomizeModule('vco_1', mods, specs));
    const p = mods[0].params;
    assert.ok(['sine', 'saw'].includes(p.wave), `opcion fuera de catalogo: ${p.wave}`);
    assert.ok(p.freq >= 20 && p.freq <= 2000, `freq fuera de rango: ${p.freq}`);
    assert.equal(p.freq, Math.round(p.freq), 'paso 1 debe dar enteros');
    assert.equal(p.level, 0.5, 'sin min/max se conserva el default');
  }
  assert.equal(randomizeModule('nope', mods, specs), null);
  assert.equal(randomizeModule('vcf_1', mods, new Map()), null);
});

test('moduleRandomizers permite un aleatorizador propio por moduleId', () => {
  const mods = moduleList();
  moduleRandomizers.set('vco', (inst, pid) => (pid === 'wave' ? 'saw' : undefined));
  try {
    randomizeModule('vco_1', mods, specs);
    assert.equal(mods[0].params.wave, 'saw', 'el custom manda en wave');
    assert.ok(mods[0].params.freq >= 20 && mods[0].params.freq <= 2000, 'el resto sigue generico');
  } finally {
    moduleRandomizers.delete('vco');
  }
});

test('duplicateModule clona parametros, hp y un instanceId libre', () => {
  const mods = moduleList();
  const first = duplicateModule('vco_1', mods, specs);
  const second = duplicateModule('vco_1', mods, specs);
  assert.equal(first.instanceId, 'vco_2');
  assert.equal(second.instanceId, 'vco_3');
  assert.equal(first.moduleId, 'vco');
  assert.equal(first.hp, 10);
  assert.deepEqual(first.params, { freq: 100, wave: 'saw', level: 0.2 });
  assert.notEqual(first.params, mods[0].params, 'los params no se comparten por referencia');
  assert.equal(mods.length, 4);
  assert.equal(duplicateModule('nope', mods, specs), null);
});

test('duplicateModuleWithInputCables replica solo los cables de entrada al clon', () => {
  const mods = moduleList();
  const cables = [
    { from: { instance: 'vco_1', port: 'out' }, to: { instance: 'vcf_1', port: 'in' }, color: 'c1' },
    { from: { instance: 'lfo_1', port: 'out' }, to: { instance: 'vcf_1', port: 'cv' }, color: null },
    { from: { instance: 'lfo_1', port: 'out' }, to: { instance: 'vcf_1', port: 'fm' }, color: null, normalled: true },
    { from: { instance: 'vcf_1', port: 'out' }, to: { instance: 'out_1', port: 'in' }, color: null },
  ];
  const res = duplicateModuleWithInputCables('vcf_1', mods, specs, cables);
  assert.equal(res.clone.instanceId, 'vcf_2');
  assert.deepEqual(res.cables, [
    { from: { instance: 'vco_1', port: 'out' }, to: { instance: 'vcf_2', port: 'in' }, color: 'c1' },
    { from: { instance: 'lfo_1', port: 'out' }, to: { instance: 'vcf_2', port: 'cv' }, color: null },
  ]);
  assert.equal(duplicateModuleWithInputCables('nope', mods, specs, cables), null);
});

test('validateModulePreset acepta el formato v1 y rechaza el resto', () => {
  const ok = validateModulePreset(preset());
  assert.equal(ok.ok, true);
  assert.equal(ok.preset.moduleId, 'vco');

  const cases = {
    'JSON roto': '{ nope',
    'array': '[]',
    'format ajeno': preset({ format: 'otro' }),
    'version futura': preset({ version: 99 }),
    'moduleId vacio': preset({ moduleId: '  ' }),
    'params no objeto': preset({ params: [1, 2] }),
    'campo desconocido': preset({ extra: true }),
  };
  for (const [label, text] of Object.entries(cases)) {
    const res = validateModulePreset(text);
    assert.equal(res.ok, false, `${label} deberia fallar`);
    assert.equal(res.reason, 'invalid', `${label} deberia ser invalid`);
    assert.equal(typeof res.detail, 'string');
  }
});

test('saveModulePreset guarda formato, version, moduleId y copia de params', () => {
  const mods = moduleList();
  const text = saveModulePreset('vco_1', mods);
  const parsed = JSON.parse(text);
  assert.equal(parsed.format, MODULE_PRESET_FORMAT);
  assert.equal(parsed.version, MODULE_PRESET_VERSION);
  assert.equal(parsed.moduleId, 'vco');
  assert.deepEqual(parsed.params, { freq: 100, wave: 'saw', level: 0.2 });
  assert.equal(saveModulePreset('nope', mods), null);
});

test('loadModulePreset escribe solo lo que declara la spec y completa con defaults', () => {
  const mods = moduleList();
  const original = mods[0].params;
  const res = loadModulePreset('vco_1', mods, specs, preset());
  assert.equal(res.ok, true);
  assert.deepEqual(mods[0].params, { freq: 880, wave: 'saw', level: 0.5 });
  assert.notEqual(mods[0].params, original, 'el preset reemplaza los params, no los muta');

  const mismatched = loadModulePreset('vcf_1', mods, specs, preset());
  assert.deepEqual(mismatched, { ok: false, reason: 'wrongModule', from: 'vco', to: 'vcf' });
  assert.equal(mods[1].params.cutoff, 800, 'el modulo destino no se toca al rechazar');

  assert.equal(loadModulePreset('nope', mods, specs, preset()).reason, 'unknownInstance');
  assert.equal(loadModulePreset('vco_1', mods, new Map(), preset()).reason, 'unknownModule');
  assert.equal(loadModulePreset('vco_1', mods, specs, 'x').reason, 'invalid');
});

test('toggleModuleBypass y toggleModulesBypass alternan bypassed correctamente', () => {
  const mods = moduleList();
  assert.equal(toggleModuleBypass('vco_1', mods)?.bypassed, true);
  assert.equal(toggleModuleBypass('vco_1', mods)?.bypassed, false);
  assert.equal(toggleModuleBypass('nope', mods), null);

  toggleModuleBypass('vco_1', mods);
  toggleModulesBypass(['vco_1', 'vcf_1'], mods);
  assert.deepEqual(mods.map((m) => Boolean(m.bypassed)), [true, true]);
  toggleModulesBypass(['vco_1', 'vcf_1'], mods);
  assert.deepEqual(mods.map((m) => Boolean(m.bypassed)), [false, false]);
  assert.equal(toggleModulesBypass(['nope'], mods), null);
});
