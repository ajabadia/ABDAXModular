import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cableIssue, validateSnapshotCables } from '../WebUI/src/io/cableValidate.mjs';

const specsById = new Map(fs.readdirSync(path.resolve('specs/modules'))
  .filter((f) => f.endsWith('.module.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.resolve('specs/modules', f), 'utf8')))
  .map((spec) => [spec.id, spec]));

const modules = [
  { instanceId: 'vco_1', moduleId: 'vco' },
  { instanceId: 'vca_1', moduleId: 'vca' },
];
const modulesById = new Map(modules.map((m) => [m.instanceId, m]));
const cable = (from, to) => ({ from: { instance: from[0], port: from[1] }, to: { instance: to[0], port: to[1] } });

test('cableIssue acepta los cables reales y explica los puertos inventados', () => {
  assert.equal(cableIssue(cable(['vco_1', 'out'], ['vca_1', 'in']), modulesById, specsById), null);
  assert.equal(cableIssue(cable(['vco_1', 'sub_out'], ['vca_1', 'cv']), modulesById, specsById), null);
  assert.equal(cableIssue(cable(['vco_1', 'out'], ['vca_1', 'inventado']), modulesById, specsById),
    'puerto de entrada inexistente: vca.inventado');
  assert.equal(cableIssue(cable(['vca_1', 'in'], ['vco_1', 'v_oct']), modulesById, specsById),
    'puerto de salida inexistente: vca.in');
  assert.equal(cableIssue(cable(['fantasma_1', 'out'], ['vca_1', 'in']), modulesById, specsById),
    'modulo fuera del rack: fantasma_1');
  assert.equal(cableIssue({ from: { instance: 'vco_1' }, to: { instance: 'vca_1', port: 'in' } }, modulesById, specsById),
    'sin origen');
  assert.equal(cableIssue({ from: { instance: 'vco_1', port: 'out' }, to: {} }, modulesById, specsById),
    'sin destino');
});

test('validateSnapshotCables conserva los validos y deja el motivo de cada descartado', () => {
  const cables = [
    cable(['vco_1', 'out'], ['vca_1', 'in']),
    cable(['vco_1', 'out'], ['vca_1', 'nope']),
    cable(['fantasma_1', 'out'], ['vca_1', 'in']),
    cable(['vco_1', 'sub_out'], ['vca_1', 'cv']),
  ];
  const { cables: kept, dropped } = validateSnapshotCables(cables, modules, specsById);
  assert.equal(kept.length, 2);
  assert.deepEqual(kept.map((c) => `${c.from.port}->${c.to.port}`), ['out->in', 'sub_out->cv']);
  assert.deepEqual(dropped.map((d) => d.reason), [
    'puerto de entrada inexistente: vca.nope',
    'modulo fuera del rack: fantasma_1',
  ]);
  assert.deepEqual(validateSnapshotCables(undefined, modules, specsById), { cables: [], dropped: [] });
});
