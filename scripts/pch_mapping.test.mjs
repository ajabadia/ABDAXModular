// Mapeos de pines y parametros del importador .pch que la ultima iteracion de fidelidad anadio.
// Cada caso construye un .pch minimo, lo importa con el catalogo real y mira el .abdmod resultante:
// lo que se comprueba es que el valor llega al parametro del manifiesto o que el cable sobrevive.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importPchToAbdmod } from '../WebUI/src/io/pchImporter.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';
import { NM_MODULES } from '../WebUI/src/io/pchTables.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPECS_DIR = path.join(ROOT, 'specs', 'modules');

function loadCatalog() {
  const map = new Map();
  for (const f of fs.readdirSync(SPECS_DIR)) {
    if (!f.endsWith('.module.json')) continue;
    const spec = JSON.parse(fs.readFileSync(path.join(SPECS_DIR, f), 'utf8'));
    map.set(spec.id, spec);
  }
  return map;
}

// .pch minimo: `modules` son filas [index, typeId]; `params` son valores de [ParameterDump] por
// index de modulo; `cables` son [destino, pin, origen, pin] (el pin del origen es salida).
function makePch({ modules, params = {}, cables = [] }) {
  const rows = [
    '[Header]', 'Version=Nord Modular patch 3.0', '[/Header]',
    '[ModuleDump]', '1', ...modules.map(([index, typeId]) => `${index} ${typeId} 0 0`), '[/ModuleDump]',
    '[ParameterDump]', '1',
    ...Object.entries(params).map(([index, values]) => `${index} ${modules.find(([i]) => String(i) === index)[1]} ${values.length} ${values.join(' ')}`),
    '[/ParameterDump]',
    '[CableDump]', '1',
    ...cables.map(([dst, dstPin, src, srcPin]) => `0 ${dst} ${dstPin} 0 ${src} ${srcPin} 1`),
    '[/CableDump]', '',
  ];
  return rows.join('\n');
}

function importPatch(pch) {
  const res = importPchToAbdmod(pch, loadCatalog(), { name: 'mapeos' });
  const patch = typeof res.patch === 'string' ? JSON.parse(res.patch) : res.patch;
  const modules = patch.rack?.modules ?? patch.modules ?? [];
  return { res, patch, modules, cables: patch.cables ?? [] };
}

const paramsOf = (modules, moduleId) => modules.find((m) => m.moduleId === moduleId)?.params ?? {};
test('MasterOsc manda sus dos moduladores de tono a puertos distintos', () => {
  const pch = makePch({
    modules: [[1, 43], [2, 43], [3, 97]],
    cables: [[3, 0, 1, 0], [3, 1, 2, 0]],
  });
  const { res, cables } = importPatch(pch);
  assert.equal(res.omittedCables, 0, 'ningun modulador del MasterOsc puede quedarse sin puerto');
  assert.deepEqual(cables.map((c) => c.to.port), ['v_oct', 'fm']);
  assert.deepEqual(NM_MODULES[97].in, ['v_oct', 'fm']);
});
test('FilterE reparte tipo, keytrack y profundidad de CV en el vcf', () => {
  const pch = makePch({
    modules: [[1, 51]],
    params: { 1: [3, 1, 127, 60, 64, 0, 100, 1, 0, 0] },
  });
  const { modules } = importPatch(pch);
  const vcf = paramsOf(modules, 'vcf');
  assert.equal(vcf.mode, 3, 'filter type 3 es el cuarto modo del vcf');
  assert.ok(Math.abs(vcf.keytrack - 64 / 127) < 1e-3, 'kbt 64 (centro) es medio keytrack');
  assert.ok(vcf.cv_amount > 0.99, 'freq mod 1 a fondo es cv_amount 1');
  assert.ok(vcf.cutoff > 20 && vcf.cutoff < 20000);
  assert.ok(vcf.resonance > 0.7 && vcf.resonance <= 1);
});
test('Phaser, LFOA y PercOsc reciben feedback, depth, phase y punch', () => {
  const pch = makePch({
    modules: [[1, 102], [2, 24], [3, 95]],
    params: {
      1: [60, 1, 0, 64, 0, 64, 2, 64, 0, 64, 127],
      2: [64, 0, 0, 0, 0, 64, 127, 0],
      3: [64, 64, 64, 127, 0, 64, 0],
    },
  });
  const { modules } = importPatch(pch);
  const phaser = paramsOf(modules, 'phaser4');
  assert.ok(Math.abs(phaser.feedback - 64 / 127) < 1e-3, 'feedback 64 es medio recorrido');
  assert.ok(Math.abs(phaser.depth - 64 / 127) < 1e-3, 'depth 64 es medio recorrido');
  assert.equal(paramsOf(modules, 'lfo').phase, 1);
  assert.equal(paramsOf(modules, 'edrum_kick').punch, 1);
});
test('los secuenciadores del G1 llenan sus 16 pasos de step_seq_16', () => {
  const pch = makePch({
    modules: [[1, 17], [2, 91]],
    params: {
      1: [15, 1, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 0, ...Array(16).fill(0)],
      2: [...Array(16).fill(0).map((_, i) => i * 8), 15],
    },
  });
  const { modules } = importPatch(pch);
  const [event, ctrl] = modules.filter((m) => m.moduleId === 'step_seq_16');
  assert.deepEqual(
    [event.params.step1, event.params.step2, event.params.step4, event.params.step13],
    [1, 0, 1, 1],
    'las compuertas del EventSeq quedan como valores 0/1 del paso',
  );
  assert.ok(Math.abs(ctrl.params.step16 - 120 / 127) < 1e-3, 'CtrlSeq lleva sus 16 valores de CV');
  assert.equal(NM_MODULES[17].params.length, 20, 'cuatro cabeceras y los 16 pasos');
  assert.deepEqual(NM_MODULES[17].params.slice(0, 4), [null, null, null, null]);
  assert.deepEqual(NM_MODULES[91].params.map((rule) => rule[0]).slice(0, 2), ['step1', 'step2']);
  assert.equal(NM_MODULES[90].params.length, 16);
});
test('un mando del G1 por encima del ultimo slot del deck no tumba el import', () => {
  const pch = [
    '[Header]', 'Version=Nord Modular patch 3.0', '[/Header]',
    '[ModuleDump]', '1', '1 7 0 0', '[/ModuleDump]',
    '[KnobMapDump]', '1 1 4 18', '1 1 4 19', '[/KnobMapDump]', '',
  ].join('\n');
  const { patch } = importPatch(pch);
  assert.ok(patch.macros?.macro_19, 'el macro del mando 19 se conserva aunque no quepa en el deck');
  assert.ok(patch.macros?.macro_20);
});
test('OscSlvFM lleva su sync al pin nuevo de pm_sine', () => {
  const pch = makePch({ modules: [[1, 85], [2, 85]], cables: [[2, 2, 1, 0]] });
  const { res, cables } = importPatch(pch);
  assert.equal(res.omittedCables, 0, 'el sync del OscSlvFM ya no puede perderse');
  assert.equal(cables.length, 1);
  assert.deepEqual(cables[0].to, { instance: 'pm_sine_2', port: 'sync' });
  assert.deepEqual(NM_MODULES[85].in, ['freq_cv', 'phase_pm', 'sync']);
});
test('el pin AM de OscC, OscSlvE y OscSlvA llega al vco por amp_cv', () => {
  const pch = makePch({
    modules: [[1, 43], [2, 9], [3, 13], [4, 14]],
    cables: [[2, 2, 1, 0], [3, 2, 1, 0], [4, 3, 1, 0]],
  });
  const { res, cables } = importPatch(pch);
  assert.equal(res.omittedCables, 0, 'los tres pines AM deben conservar su cable');
  assert.deepEqual(cables.map((c) => c.to.port), ['amp_cv', 'amp_cv', 'amp_cv']);
  assert.equal(NM_MODULES[9].in[2], 'amp_cv', 'OscC expone su AM en el tercer conector');
  assert.equal(NM_MODULES[13].in[2], 'amp_cv', 'OscSlvE expone su AM en el tercer conector');
  assert.equal(NM_MODULES[14].in[3], 'amp_cv', 'OscSlvA expone su AM en el cuarto conector');
});
test('un EventSeq solo con sus cabeceras deja los pasos en su valor por defecto', () => {
  const pch = makePch({ modules: [[1, 17]], params: { 1: [15, 1, 1, 0] } });
  const { res, modules } = importPatch(pch);
  assert.equal(res.omittedCables, 0);
  const steps = paramsOf(modules, 'step_seq_16');
  assert.equal(steps.step1, 0.1, 'sin valor en el dump no se inventa un paso');
  assert.equal(Object.keys(steps).length, 16);
});
test('Bloque G Nord G1: Overdrive pin1, ClkGen pin0 y RingMod pin2 no se pierden', () => {
  const cases = [
    { typeId: 62, moduleId: 'analog_overdrive', pin: 1, port: 'drive_cv' },
    { typeId: 68, moduleId: 'clock_sync', pin: 0, port: 'reset' },
    { typeId: 117, moduleId: 'ring_mod', pin: 2, port: 'mix_cv' },
  ];
  for (const c of cases) {
    const sourceTypeId = 1; // Keyboard como origen minimo; `wireCables` valida el destino por puerto.
    const { cables } = importPatch(makePch({ modules: [[1, sourceTypeId], [c.typeId, c.typeId]], cables: [[c.typeId, c.pin, 1, 0]] }));
    const targetInstance = `${c.moduleId}_1`;
    const found = cables.find((cable) => cable.to.instance === targetInstance && cable.to.port === c.port);
    assert.ok(found, `${c.moduleId} pin${c.pin} -> ${c.port}; cables=${JSON.stringify(cables)}`);
  }
});
const validPatch = (pch, label) => { const { patch } = importPatch(pch); const r = parseAndValidateAbdmod(JSON.stringify(patch), loadCatalog()); assert.equal(r.ok, true, `${label}: ${r.errors?.join('; ')}`); return patch; };
const cable = (cables, from, to) => cables.some((c) => `${c.from.instance}.${c.from.port}` === from && `${c.to.instance}.${c.to.port}` === to);
test('PercOsc amp inserta vca detrás; sin amp no inserta vca', () => {
  const modules = [[1, 1], [95, 95], [4, 4]];
  const withAmp = validPatch(makePch({ modules, cables: [[95, 1, 1, 0], [4, 0, 95, 0]] }), 'PercOsc amp'); const ampCables = withAmp.cables;
  const vca = withAmp.rack.modules.find((m) => m.moduleId === 'vca' && m.instanceId.startsWith('pch_')); assert.ok(vca); const id = vca.instanceId;
  assert.ok(cable(ampCables, 'edrum_kick_1.out', `${id}.in`)); assert.ok(cable(ampCables, 'midi_cv_1.v_oct', `${id}.cv`)); assert.ok(cable(ampCables, `${id}.out`, 'audio_out_1.in_l')); assert.ok(!cable(ampCables, 'edrum_kick_1.out', 'audio_out_1.in_l'));
  assert.equal(withAmp.rack.modules.filter((m) => m.moduleId === 'vca').length, 1); // solo el VCA automatico (patch minimo sin VCA original)
  const withoutAmp = validPatch(makePch({ modules, cables: [[4, 0, 95, 0]] }), 'PercOsc sin amp'); assert.ok(!withoutAmp.rack.modules.some((m) => m.instanceId.startsWith('pch_vca_'))); assert.ok(cable(withoutAmp.cables, 'edrum_kick_1.out', 'audio_out_1.in_l'));
});
test('dos cables en la misma entrada insertan mixer en suma unitaria', () => {
  const patch = validPatch(makePch({ modules: [[1, 1], [7, 7], [2, 2], [4, 4]], cables: [[7, 2, 1, 0], [7, 2, 2, 0], [4, 0, 7, 0]] }), 'colision');
  const mixer = patch.rack.modules.find((m) => m.instanceId.startsWith('pch_mixer_')); assert.ok(mixer); const id = mixer.instanceId;
  assert.equal(mixer.moduleId, 'mixer'); assert.equal(mixer.params.master, 1); for (let i = 1; i <= 4; i++) assert.equal(mixer.params[`gain_${i}`], 1);
  assert.ok(cable(patch.cables, 'midi_cv_1.v_oct', `${id}.in_1`)); assert.ok(cable(patch.cables, 'audio_in_1.out_l', `${id}.in_2`)); assert.ok(cable(patch.cables, `${id}.out`, 'vco_1.v_oct')); assert.ok(!cable(patch.cables, 'midi_cv_1.v_oct', 'vco_1.v_oct')); assert.ok(!cable(patch.cables, 'audio_in_1.out_l', 'vco_1.v_oct'));
});
test('AD-Env amp con vca1.cv ocupado inserta segundo vca en serie', () => {
  const patch = validPatch(makePch({ modules: [[1, 1], [84, 84], [4, 4]], cables: [[84, 0, 1, 1], [84, 2, 1, 1], [4, 0, 84, 1]] }), 'AD-Env'); const cs = patch.cables; const v2 = patch.rack.modules.find((m) => m.instanceId.startsWith('pch_vca_')); assert.ok(v2); const id = v2.instanceId;
  assert.ok(cable(cs, 'env_ad_1.env', 'vca_1.cv')); assert.ok(cable(cs, 'vca_1.out', `${id}.in`)); assert.ok(cable(cs, 'midi_cv_1.gate', `${id}.cv`)); assert.ok(cable(cs, `${id}.out`, 'audio_out_1.in_l')); assert.ok(!cable(cs, 'midi_cv_1.gate', 'vca_1.cv')); assert.ok(!cable(cs, 'vca_1.out', 'audio_out_1.in_l'));
});
test('KeyQuant mapea 12 notas activas a quantizer scale + tonic', () => {
  const dMajor = [0,1,1,0,1,0,1,1,0,1,0,1]; const vals = [127, ...dMajor, 0]; // D E F# G A B C# + D
  const patch = validPatch(makePch({ modules: [[98, 98], [4, 4]], params: { 98: vals }, cables: [[4, 0, 98, 0]] }), 'KeyQuant');
  const q = patch.rack.modules.find((m) => m.moduleId === 'quantizer'); assert.ok(q); assert.equal(q.params.scale, 1); assert.equal(q.params.tonic, 2);
});
test('Block G restantes: Clip + ADSR + LFOB + Digitizer + AHD + Compressor', () => {
  assert.deepEqual(NM_MODULES[61].in, ['in', 'drive_cv']);
  const adsr = NM_MODULES[20];
  assert.deepEqual(adsr.in, [null, 'gate', 'retrig', null]); assert.deepEqual(adsr.out, ['env_out', null]);
  assert.deepEqual(adsr.split, { moduleId: 'vca', in: { 0: 'in', 3: 'cv' }, out: { 1: 'out' }, internal: ['env_out', 'cv'] });
  assert.deepEqual(NM_MODULES[25].in, ['rate_cv', 'reset', 'pw_cv']); assert.ok(NM_MODULES[25].params.some((r) => r?.[0] === 'pw'));
  assert.equal(NM_MODULES[118].in[1], 'rate_cv'); assert.ok(NM_MODULES[118].in.includes('in_l')); assert.ok(NM_MODULES[118].in.includes('in_r'));
  const ahd = NM_MODULES[46]; assert.deepEqual(ahd.in.slice(0, 4), ['trig', 'attack_cv', 'hold_cv', 'decay_cv']); assert.equal(ahd.split.moduleId, 'vca');
  assert.deepEqual(NM_MODULES[21].in, ['in_l', 'in_r', 'sidechain']);
  assert.deepEqual(NM_MODULES[92].params.map((r) => r?.[0]), ['cutoff', 'keytrack', 'resonance', 'cv_amount']);
  const patch = validPatch(makePch({ modules: [[61, 61], [20, 20], [25, 25], [118, 118], [46, 46], [21, 21], [92, 92], [4, 4]], params: { 92: [64, 127, 64, 127] } }), 'BlockG restantes');
  const f = patch.rack.modules.find((m) => m.moduleId === 'vcf'); assert.ok(f.params.keytrack > 0.9 && f.params.cv_amount > 0.9);
});
