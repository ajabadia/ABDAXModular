import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildPatchPreset, validatePatchPreset } from '../WebUI/src/io/presetStore.mjs';
import { validateSelection } from '../WebUI/src/preview/selectionPreset.mjs';

const specsById = new Map(fs.readdirSync(path.resolve('specs/modules'))
  .filter((f) => f.endsWith('.module.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.resolve('specs/modules', f), 'utf8')))
  .map((spec) => [spec.id, spec]));

const selection = (cables) => JSON.stringify({
  format: 'abdm-selection',
  version: 1,
  name: 'sel',
  modules: [{ instanceId: 'vco_1', moduleId: 'vco' }, { instanceId: 'vca_1', moduleId: 'vca' }],
  cables,
});
const wire = (fromPort, toPort) => [{
  from: { instance: 'vco_1', port: fromPort },
  to: { instance: 'vca_1', port: toPort },
}];

test('validateSelection comprueba existencia y direccion de los puertos con specs', () => {
  assert.equal(validateSelection(selection(wire('out', 'in')), specsById).ok, true);

  const invented = validateSelection(selection(wire('out', 'inventado')), specsById);
  assert.equal(invented.ok, false);
  assert.match(invented.detail, /puerto de entrada inexistente: vca\.inventado/);

  // `v_oct` es una entrada de vco: usarla como salida debe fallar.
  const wrongDirection = validateSelection(selection(wire('v_oct', 'in')), specsById);
  assert.equal(wrongDirection.ok, false);
  assert.match(wrongDirection.detail, /puerto de salida inexistente: vco\.v_oct/);

  // Un modulo fuera del catalogo no es un cable roto: lo poda pruneSelection.
  const unknownModule = JSON.stringify({
    format: 'abdm-selection',
    version: 1,
    name: 'x',
    modules: [{ instanceId: 'vco_1', moduleId: 'vco' }, { instanceId: 'zz_1', moduleId: 'no_existe' }],
    cables: [{ from: { instance: 'zz_1', port: 'out' }, to: { instance: 'vco_1', port: 'v_oct' } }],
  });
  assert.equal(validateSelection(unknownModule, specsById).ok, true);

  // Sin specs se mantiene el comportamiento anterior: solo la forma.
  assert.equal(validateSelection(selection(wire('out', 'inventado'))).ok, true);
});

test('validatePatchPreset delega en parseAndValidateAbdmod cuando recibe specs', () => {
  const fixture = JSON.parse(fs.readFileSync(path.resolve('specs/fixtures/classic_mono_bass.abdmod'), 'utf8'));
  assert.equal(validatePatchPreset(buildPatchPreset({ name: 'bass', patch: fixture }), specsById).ok, true);

  const [first] = fixture.cables;
  const badPatch = { ...fixture, cables: [{ ...first, to: { ...first.to, port: 'inventado' } }] };
  const bad = validatePatchPreset(buildPatchPreset({ name: 'bass', patch: badPatch }), specsById);
  assert.equal(bad.ok, false);
  assert.match(bad.detail, /puerto de entrada inexistente en .*: inventado/);

  assert.equal(validatePatchPreset(buildPatchPreset({ name: 'bass', patch: badPatch })).ok, true,
    'sin specs solo se comprueba la forma');
});
