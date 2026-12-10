// Orden de las seis salidas de buttercoef3: el mismo que el objeto Pd, norm1, norm2, real1, real2, imag2a, imag2b.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { PD_PORTS } from '../WebUI/src/io/pdTables.mjs';

const catalog = new Map(fs.readdirSync(path.resolve('specs/modules'))
  .filter((file) => file.endsWith('.module.json'))
  .map((file) => JSON.parse(fs.readFileSync(path.resolve('specs/modules', file), 'utf8')))
  .map((spec) => [spec.id, spec]));

const EXPECTED = ['norm_1', 'norm_2', 'real_1', 'real_2', 'imag_2a', 'imag_2b'];

test('buttercoef3 declara las salidas en el orden del objeto Pd', () => {
  assert.deepEqual(PD_PORTS.buttercoef3.out, EXPECTED);
  assert.deepEqual(catalog.get('buttercoef3').ports.filter((p) => p.direction === 'out').map((p) => p.id), EXPECTED);
});

test('cada outlet de buttercoef3 vuelve con su puerto y su cable', () => {
  const lines = ['#N canvas 0 0 500 400 12;', '#X obj 10 10 buttercoef3;'];
  for (let i = 0; i < EXPECTED.length; i += 1) lines.push(`#X obj ${200 + i * 20} 10 *~;`);
  for (let i = 0; i < EXPECTED.length; i += 1) lines.push(`#X connect 0 ${i} ${i + 1} 1;`);
  const res = importPdToAbdmod(`${lines.join('\n')}\n`, catalog);
  assert.deepEqual(res.unsupportedObjects, []);
  assert.equal(res.patch.cables.length, EXPECTED.length);
  const byInstance = new Map(res.patch.rack.modules.map((m) => [m.instanceId, m.moduleId]));
  const got = res.patch.cables
    .filter((cable) => byInstance.get(cable.from.instance) === 'buttercoef3')
    .map((cable) => cable.from.port);
  assert.deepEqual(got.sort(), [...EXPECTED].sort());
});
