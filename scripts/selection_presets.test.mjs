// Sub-patches (`abdm-selection` v1): extraccion de modulos y cables internos, validacion del JSON,
// poda al catalogo actual y append al patch reutilizando `mergeRackAppend` (renombrado de colisiones
// y remapeo de cables sin tocar lo que ya habia en el rack).
import test from 'node:test';
import assert from 'node:assert/strict';
import { appendSelection, buildSelectionPreset, extractSelection, internalCables, pruneSelection, validateSelection } from '../WebUI/src/preview/selectionPreset.mjs';

const MODULES = [
  { instanceId: 'vco_1', moduleId: 'vco', params: { tune: 3 }, skin: 'juno', hp: 10 },
  { instanceId: 'vcf_1', moduleId: 'vcf', params: { cutoff: 0.4 }, locked: true, lockedRow: 1, lockedCol: 2, targetRow: 2 },
  { instanceId: 'mix_1', moduleId: 'mixer', params: {} },
];
const CABLES = [
  { id: 'c1', from: { instance: 'vco_1', port: 'out' }, to: { instance: 'vcf_1', port: 'in' }, color: 'red' },
  { id: 'c2', from: { instance: 'vcf_1', port: 'out' }, to: { instance: 'mix_1', port: 'in_1' } },
  { id: 'c3', from: { instance: 'vco_1', port: 'out' }, to: { instance: 'vcf_1', port: 'cv' }, normalled: true },
  { id: 'c4', from: { instance: 'mix_1', port: 'out' }, to: { instance: 'vco_1', port: 'in' } },
];

test('extractSelection toma solo los ids pedidos, en orden del rack y con params clonados', () => {
  const sel = extractSelection(['vcf_1', 'vco_1'], MODULES, CABLES);
  assert.deepEqual(sel.modules.map((m) => m.instanceId), ['vco_1', 'vcf_1'], 'orden del rack, no el de los ids');
  assert.equal(sel.format, 'abdm-selection');
  assert.equal(sel.version, 1);
  assert.deepEqual(sel.modules[0].params, { tune: 3 });
  sel.modules[0].params.tune = 99;
  assert.equal(MODULES[0].params.tune, 3, 'los params se clonan');
  assert.equal(sel.modules[0].hp, undefined, 'un bloque no guarda su hueco en el rack');
  assert.equal(sel.modules[1].locked, undefined, 'tampoco el bloqueo de posicion');
  assert.equal(sel.modules[1].targetRow, undefined);
});

test('extractSelection ignora ids que no existen en el rack', () => {
  const sel = extractSelection(['vco_1', 'fantasma'], MODULES, CABLES);
  assert.deepEqual(sel.modules.map((m) => m.instanceId), ['vco_1']);
  assert.deepEqual(sel.cables, [], 'sin el otro extremo no queda cable interno');
  assert.deepEqual(extractSelection([], MODULES, CABLES), { format: 'abdm-selection', version: 1, name: '', modules: [], cables: [] });
});

test('internalCables exige los dos extremos dentro y descarta los normalled', () => {
  assert.deepEqual(internalCables(CABLES, ['vco_1', 'vcf_1']).map((c) => c.to.port), ['in'], 'c2 sale de la seleccion, c3 es implicito');
  assert.deepEqual(internalCables(CABLES, ['vco_1', 'vcf_1'])[0], { from: { instance: 'vco_1', port: 'out' }, to: { instance: 'vcf_1', port: 'in' }, color: 'red' });
  assert.deepEqual(internalCables(CABLES, ['vcf_1', 'mix_1']).length, 1, 'c2 es interno a esta otra seleccion');
  assert.deepEqual(internalCables(undefined, ['vco_1']), []);
});

test('buildSelectionPreset produce JSON reimportable con el nombre puesto', () => {
  const text = buildSelectionPreset({ name: 'bass-sel2', ids: ['vco_1', 'vcf_1'], allModules: MODULES, cables: CABLES });
  const back = validateSelection(text);
  assert.equal(back.ok, true);
  assert.equal(back.selection.name, 'bass-sel2');
  assert.deepEqual(back.selection.modules.map((m) => m.instanceId), ['vco_1', 'vcf_1']);
  assert.equal(back.selection.cables.length, 1);
  assert.ok(text.endsWith('\n'), 'termina en salto de linea como el resto de presets');
});

test('validateSelection rechaza formato, version, listas vacias y modulos incompletos', () => {
  const base = { format: 'abdm-selection', version: 1, name: 'x', modules: [{ instanceId: 'vco_1', moduleId: 'vco' }], cables: [] };
  assert.equal(validateSelection(JSON.stringify(base)).ok, true);
  assert.equal(validateSelection(JSON.stringify({ ...base, cables: undefined })).ok, true, 'cables es opcional');
  assert.deepEqual(validateSelection(JSON.stringify({ ...base, cables: undefined })).selection.cables, []);
  assert.equal(validateSelection(JSON.stringify({ ...base, format: 'abdm-patch-preset' })).ok, false);
  assert.equal(validateSelection(JSON.stringify({ ...base, version: 2 })).ok, false);
  assert.equal(validateSelection(JSON.stringify({ ...base, modules: [] })).ok, false, 'sin modulos no es un sub-patch');
  assert.equal(validateSelection(JSON.stringify({ ...base, modules: [{ instanceId: 'vco_1' }] })).ok, false);
  assert.equal(validateSelection(JSON.stringify({ ...base, cables: {} })).ok, false);
  assert.equal(validateSelection('[]').ok, false);
  assert.equal(validateSelection('{roto').ok, false);
  assert.equal(validateSelection('null').ok, false);
  assert.equal(validateSelection(JSON.stringify(base)).selection.version, 1);
});

test('pruneSelection deja los modulos del catalogo y tira sus cables', () => {
  const specs = new Map([['vco', {}], ['vcf', {}]]);
  const selection = { format: 'abdm-selection', version: 1, name: '', modules: MODULES, cables: extractSelection(['vco_1', 'vcf_1', 'mix_1'], MODULES, CABLES).cables };
  const pruned = pruneSelection(selection, specs);
  assert.deepEqual(pruned.selection.modules.map((m) => m.instanceId), ['vco_1', 'vcf_1']);
  assert.deepEqual(pruned.missing, ['mixer']);
  assert.equal(pruned.selection.cables.length, 1, 'el cable 1 -> 1 sobrevive; el que tocaba mix_1 no');
});

test('appendSelection renombra colisiones, remapea cables y no toca el rack actual', () => {
  const current = {
    metadata: { name: 'rack' },
    rack: { modules: [{ instanceId: 'vco_1', moduleId: 'vco', params: {} }] },
    cables: [{ id: 'ca1', from: { instance: 'vco_1', port: 'out' }, to: { instance: 'vcf_9', port: 'in' } }],
  };
  const selection = extractSelection(['vco_1', 'vcf_1'], MODULES, CABLES);
  const { patch, addedIds } = appendSelection(current, selection);
  assert.deepEqual(addedIds, ['vco_1_2', 'vcf_1'], 'solo se renombra lo que colisiona');
  assert.deepEqual(patch.rack.modules.map((m) => m.instanceId), ['vco_1', 'vco_1_2', 'vcf_1']);
  assert.equal(patch.rack.modules[0].instanceId, 'vco_1', 'el modulo que ya estaba sigue igual');
  assert.equal(patch.metadata.name, 'rack', 'la metadata del rack manda');
  assert.equal(patch.cables.length, 2);
  assert.deepEqual(patch.cables[0], current.cables[0], 'el cable existente queda intacto');
  assert.deepEqual(patch.cables[1].from, { instance: 'vco_1_2', port: 'out' }, 'el cable apunta al clon');
  assert.deepEqual(patch.cables[1].to, { instance: 'vcf_1', port: 'in' }, 'el extremo sin colision conserva su id');
  assert.equal(patch.cables[1].id, 'ca1x', 'ids de cable unicos frente a los ya usados');
  assert.equal(current.cables.length, 1, 'appendSelection no muta el patch actual');
});

test('appendSelection sobre un rack vacio no inventa sufijos', () => {
  const selection = extractSelection(['vco_1'], MODULES, CABLES);
  const { patch, addedIds } = appendSelection({ rack: { modules: [] }, cables: [] }, selection);
  assert.deepEqual(addedIds, ['vco_1']);
  assert.deepEqual(patch.rack.modules.map((m) => m.instanceId), ['vco_1']);
  assert.deepEqual(patch.cables, []);
  assert.deepEqual(appendSelection(undefined, selection).addedIds, ['vco_1'], 'sin patch actual tambien suma');
});
