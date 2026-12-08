import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeAbdmod, parseAndValidateAbdmod, stringifyAbdmod } from '../WebUI/src/io/patchSerializer.mjs';

const tuningTable = Array.from({ length: 128 }, (_, i) => (i - 60) / 12 + 0.125);
const modules = [{ instanceId: 'quantizer_1', moduleId: 'quantizer', tuningName: 'Microtonal test', tuningTable, params: { scale: 4095 } }];
const specsById = new Map([['quantizer', { id: 'quantizer' }]]);

test('patchSerializer conserva tuningName + tuningTable en serializacion y round-trip', () => {
  const patch = serializeAbdmod({ modules });
  const mod = patch.rack.modules[0];
  assert.equal(mod.tuningName, 'Microtonal test');
  assert.deepEqual(mod.tuningTable, tuningTable);
  assert.equal(mod.tuningTable.length, 128);

  const restored = parseAndValidateAbdmod(stringifyAbdmod(patch), specsById);
  assert.equal(restored.ok, true, restored.errors?.join('\n'));
  const roundTrip = restored.patch.rack.modules[0];
  assert.equal(roundTrip.tuningName, 'Microtonal test');
  assert.deepEqual(roundTrip.tuningTable, tuningTable);
});

test('patchSerializer deja patches sin afinacion custom sin campos extra', () => {
  const patch = serializeAbdmod({ modules: [{ instanceId: 'q', moduleId: 'quantizer' }] });
  assert.equal('tuningName' in patch.rack.modules[0], false);
  assert.equal('tuningTable' in patch.rack.modules[0], false);
  const restored = parseAndValidateAbdmod(patch, specsById);
  assert.equal(restored.ok, true);
  assert.equal(restored.patch.rack.modules[0].tuningName, undefined);
  assert.equal(restored.patch.rack.modules[0].tuningTable, undefined);
});
