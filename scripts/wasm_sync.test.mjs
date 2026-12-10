import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import {
  MODULE_ID_TO_ENUM,
  PARAM_KEY_TO_ID,
  buildSyncGraphPayload,
  createInstanceKeyRegistry,
  getModuleEnumId,
  getParamEnumId,
  getPortLocalIndex,
} from '../WebUI/src/preview/wasmSync.mjs';
import { syncWarningText } from '../WebUI/src/preview/syncWarnings.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const parseCppEnum = (headerText, enumName) => {
  const re = new RegExp(`enum class ${enumName}\\s*:\\s*std::uint(?:8|16)_t\\s*\\{([\\s\\S]*?)\\};`);
  const m = headerText.match(re);
  assert.ok(m, `No se encontro enum class ${enumName} en ModuleSpecs.gen.h`);
  const entries = new Map();
  for (const line of m[1].split('\n')) {
    const item = line.trim().match(/^([a-z0-9_]+)\s*=\s*(\d+),?$/);
    if (item) entries.set(item[1], Number(item[2]));
  }
  return entries;
};

const loadAllSpecs = () => {
  const dir = path.join(root, 'specs', 'modules');
  const map = new Map();
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.module.json')) continue;
    const spec = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    map.set(spec.id, spec);
  }
  return map;
};

test('wasmSync tiene paridad 1-a-1 con ModuleId y ParamId de ModuleSpecs.gen.h', () => {
  const header = fs.readFileSync(path.join(root, 'Source', 'Generated', 'ModuleSpecs.gen.h'), 'utf8');
  const cppModules = parseCppEnum(header, 'ModuleId');
  const cppParams = parseCppEnum(header, 'ParamId');
  cppParams.delete('none');

  assert.equal(Object.keys(MODULE_ID_TO_ENUM).length, 234);
  assert.equal(cppModules.size, 234);
  for (const [name, val] of cppModules) {
    assert.equal(getModuleEnumId(name), val, `Mismatch ModuleId ${name}`);
  }

  assert.equal(Object.keys(PARAM_KEY_TO_ID).length, 798);
  assert.equal(cppParams.size, 798);
  for (const [key, val] of cppParams) {
    assert.equal(PARAM_KEY_TO_ID[key], val, `Mismatch ParamId ${key}`);
  }
  assert.equal(getParamEnumId('vcf', 'cutoff'), cppParams.get('vcf_cutoff'));
  assert.equal(getParamEnumId('vco', 'coarse'), cppParams.get('vco_coarse'));
});

test('getPortLocalIndex y buildSyncGraphPayload mapean classic_mono_bass correctamente', () => {
  const specsById = loadAllSpecs();
  const patch = JSON.parse(fs.readFileSync(path.join(root, 'specs', 'fixtures', 'classic_mono_bass.abdmod'), 'utf8'));

  assert.equal(getPortLocalIndex(specsById.get('midi_cv'), 'v_oct', 'out'), 0);
  assert.equal(getPortLocalIndex(specsById.get('midi_cv'), 'gate', 'out'), 1);
  assert.equal(getPortLocalIndex(specsById.get('vcf'), 'in', 'in'), 0);
  assert.equal(getPortLocalIndex(specsById.get('vcf'), 'cutoff_cv', 'in'), 1);
  assert.equal(getPortLocalIndex(specsById.get('audio_out'), 'in_r', 'in'), 1);

  const keyRegistry = createInstanceKeyRegistry();
  const payload = buildSyncGraphPayload({
    modules: patch.rack.modules,
    cables: patch.cables,
    specsById,
    keyRegistry,
  });

  assert.equal(payload.nodes.length, 8);
  assert.equal(payload.wires.length, patch.cables.length);
  assert.equal(payload.audioInKey, 0);
  assert.equal(payload.audioOutKey, keyRegistry.get('m_out'));
  assert.ok(payload.params.some((p) => p.paramId === PARAM_KEY_TO_ID.vco_coarse && p.value === -12));
});

test('buildSyncGraphPayload mantiene instanceKey estable y excluye normalled pisado por manual', () => {
  const specsById = loadAllSpecs();
  const keyRegistry = createInstanceKeyRegistry();
  const modules = [
    { instanceId: 'vco_1', moduleId: 'vco', params: {} },
    { instanceId: 'lfo_1', moduleId: 'lfo', params: {} },
    { instanceId: 'vcf_1', moduleId: 'vcf', params: {} },
  ];
  const cables = [
    { from: { instance: 'vco_1', port: 'out' }, to: { instance: 'vcf_1', port: 'in' }, normalled: true },
    { from: { instance: 'lfo_1', port: 'out' }, to: { instance: 'vcf_1', port: 'in' }, normalled: false },
  ];

  const p1 = buildSyncGraphPayload({ modules, cables, specsById, keyRegistry });
  assert.equal(p1.wires.length, 1);
  assert.equal(p1.wires[0].fromKey, keyRegistry.get('lfo_1'));
  assert.equal(p1.wires[0].normalled, false);

  const vcfKeyBefore = keyRegistry.get('vcf_1');
  const p2 = buildSyncGraphPayload({
    modules: [modules[0], modules[2], { instanceId: 'vca_1', moduleId: 'vca', params: {} }],
    cables: [{ from: { instance: 'vco_1', port: 'out' }, to: { instance: 'vcf_1', port: 'in' }, normalled: true }],
    specsById,
    keyRegistry,
    includeNormalled: false,
  });
  assert.equal(keyRegistry.get('vcf_1'), vcfKeyBefore);
  assert.equal(p2.wires.length, 0);
});

test('buildSyncGraphPayload avisa de cada cable con puerto no resoluble', () => {
  const specsById = loadAllSpecs();
  const modules = [
    { instanceId: 'vco_1', moduleId: 'vco', params: {} },
    { instanceId: 'vca_1', moduleId: 'vca', params: {} },
  ];
  const wire = (from, to) => ({ from: { instance: from[0], port: from[1] }, to: { instance: to[0], port: to[1] } });
  const payload = buildSyncGraphPayload({
    modules,
    cables: [
      wire(['vco_1', 'out'], ['vca_1', 'in']),
      wire(['vco_1', 'out'], ['vca_1', 'inventado']),
      wire(['fantasma_1', 'out'], ['vca_1', 'in']),
    ],
    specsById,
  });
  assert.equal(payload.wires.length, 1, 'el cable inventado no llega al motor');
  assert.deepEqual(payload.warnings, [
    { code: 'puerto_no_resoluble', cable: { from: { instance: 'vco_1', port: 'out' }, to: { instance: 'vca_1', port: 'inventado' } } },
    { code: 'fuera_del_rack', cable: { from: { instance: 'fantasma_1', port: 'out' }, to: { instance: 'vca_1', port: 'in' } } },
  ]);
});

test('un cable manual que no resuelve no silencia el normalled del mismo destino', () => {
  const specsById = loadAllSpecs();
  const modules = [
    { instanceId: 'vco_1', moduleId: 'vco', params: {} },
    { instanceId: 'vca_1', moduleId: 'vca', params: {} },
  ];
  const build = (manual) => buildSyncGraphPayload({
    modules,
    cables: [manual, { from: { instance: 'vco_1', port: 'out' }, to: { instance: 'vca_1', port: 'in' }, normalled: true }],
    specsById,
  });
  // El manual roto avisa, pero el normalled del destino sigue llegando al motor.
  const fuera = build({ from: { instance: 'fantasma_1', port: 'out' }, to: { instance: 'vca_1', port: 'in' } });
  assert.equal(fuera.wires.length, 1, 'el normalled no puede perderse en silencio');
  assert.equal(fuera.wires[0].normalled, true);
  assert.deepEqual(fuera.warnings.map((w) => w.code), ['fuera_del_rack']);
  const puerto = build({ from: { instance: 'vco_1', port: 'inventado' }, to: { instance: 'vca_1', port: 'in' } });
  assert.equal(puerto.wires.length, 1);
  assert.deepEqual(puerto.warnings.map((w) => w.code), ['puerto_no_resoluble']);
});

test('los avisos son estructurados, distinguen modulo sin equivalente y deduplican cables', () => {
  const specsById = loadAllSpecs();
  const modules = [{ instanceId: 'vco_1', moduleId: 'vco', params: {} }, { instanceId: 'vca_1', moduleId: 'vca', params: {} }, { instanceId: 'raro_1', moduleId: 'no_existe', params: {} }];
  const cable = (from, to) => ({ from: { instance: from[0], port: from[1] }, to: { instance: to[0], port: to[1] } });
  const cables = [cable(['vco_1', 'out'], ['vca_1', 'in']), cable(['vco_1', 'out'], ['vca_1', 'in']), cable(['raro_1', 'out'], ['vca_1', 'in'])];
  const payload = buildSyncGraphPayload({ modules, cables, specsById });
  assert.equal(payload.wires.length, 1, 'el duplicado no se envia dos veces al motor');
  assert.deepEqual(payload.warnings.map((w) => w.code), ['cable_duplicado', 'modulo_sin_equivalente']);
  assert.equal(syncWarningText(payload.warnings[0]), 'cable duplicado: vco_1.out -> vca_1.in'); assert.equal(syncWarningText(payload.warnings[1]), 'modulo sin equivalente en el motor: raro_1.out -> vca_1.in');
});

test('ficheros de Encargo 7 cumplen <200 lineas, LF, sin BOM, 0 emojis, 0 colores literales y 0 __JUCE__', () => {
  const files = [
    'WebUI/src/preview/wasmSync.mjs',
    'WebUI/src/preview/audioController.mjs',
    'WebUI/src/preview/rackState.mjs',
    'WebUI/src/preview/app.mjs',
    'WebUI/src/preview/autoFaceplate.mjs',
    'WebUI/src/preview/preview.css',
  ];
  const emojiRe = /[\u{1F000}-\u{1FAFF}]/u;
  const colorRe = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/u;

  for (const rel of files) {
    const buf = fs.readFileSync(path.join(root, rel));
    assert.equal(buf[0] === 0xef, false, `BOM detectado en ${rel}`);
    const text = buf.toString('utf8');
    assert.equal(text.includes('\r'), false, `CRLF detectado en ${rel}`);
    const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
    assert.ok(lines < 200, `${rel} supera 200 lineas: ${lines}`);
    assert.equal(emojiRe.test(text), false, `Emoji detectado en ${rel}`);
    assert.equal(colorRe.test(text), false, `Color literal detectado en ${rel}`);
    assert.equal(text.includes('window.__JUCE__'), false, `window.__JUCE__ detectado en ${rel}`);
  }
});

test('abdmWorklet.js lee n.moduleIdEnum al construir grafo WASM', () => {
  const worklet = fs.readFileSync(path.join(root, 'WebUI', 'src', 'wasm', 'abdmWorklet.js'), 'utf8');
  assert.ok(worklet.includes('moduleIdEnum'), 'abdmWorklet.js debe leer n.moduleIdEnum desde buildSyncGraphPayload');
});
