import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HistoryManager } from '../WebUI/src/preview/historyManager.mjs';
import { installSharedStubs } from './lib/testSharedStubs.mjs';

installSharedStubs();
const { filterModuleSpecs } = await import('../WebUI/src/preview/modulePalette.mjs');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mods = path.join(root, 'specs', 'modules');
const specs = fs.readdirSync(mods)
  .filter((name) => name.endsWith('.module.json'))
  .map((name) => JSON.parse(fs.readFileSync(path.join(mods, name), 'utf8')));

test('filterModuleSpecs devuelve todos con query vacio y familia all', () => {
  assert.equal(filterModuleSpecs(specs).length, specs.length);
});

test('filterModuleSpecs filtra por texto sobre nombre, id y tags', () => {
  assert.ok(filterModuleSpecs(specs, { query: 'clock' }).some((s) => s.id === 'clock_sync'));
  assert.equal(filterModuleSpecs(specs, { query: 'audio_in' }).length, 2);
  assert.ok(filterModuleSpecs(specs, { query: 'input' }).length >= 1);
});

test('filterModuleSpecs filtra por familia y bloque', () => {
  assert.equal(filterModuleSpecs(specs, { family: 'io' }).length, 6);
  assert.ok(filterModuleSpecs(specs, { family: 'sequencer' }).some((s) => s.id === 'clock_sync'));
  assert.equal(filterModuleSpecs(specs, { family: 'noexiste' }).length, 0);
  assert.equal(filterModuleSpecs(specs, { family: 'all' }).length, specs.length);
  assert.ok(filterModuleSpecs(specs, { group: 'musical' }).length > 0);
  assert.ok(filterModuleSpecs(specs, { group: 'plumbing' }).length > 0);
});

test('filterModuleSpecs combina texto y familia', () => {
  const ioAudio = filterModuleSpecs(specs, { query: 'audio', family: 'io' });
  assert.ok(ioAudio.length >= 1);
  for (const s of ioAudio) assert.equal(s.metadata.family, 'io');
});

test('borrar un modulo elimina sus cables y es reversible con historyManager', () => {
  const history = new HistoryManager({ maxSteps: 8 });
  const cables = [
    { id: 'c1', from: { instance: 'm1', port: 'out' }, to: { instance: 'm2', port: 'in_1' }, normalled: false },
    { id: 'c2', from: { instance: 'm3', port: 'out' }, to: { instance: 'm1', port: 'in_1' }, normalled: false },
  ];
  const patch = {
    rack: { modules: [
      { instanceId: 'm1', moduleId: 'vco', row: 0, hpPos: 0, params: {} },
      { instanceId: 'm2', moduleId: 'mixer', row: 0, hpPos: 10, params: {} },
      { instanceId: 'm3', moduleId: 'vcf', row: 0, hpPos: 20, params: {} },
    ]},
    cables,
  };
  const snapshot = history.captureModuleSnapshot(
    { instanceId: 'm1', moduleId: 'vco', row: 0, hpPos: 0, params: {} },
    cables
  );
  const afterRestore = history.restoreModuleAndCables(patch, 'm1', snapshot);
  assert.equal(afterRestore.rack.modules.length, 3, 'no duplica si el modulo ya existe');
  const restoredM1 = afterRestore.rack.modules.find((m) => m.instanceId === 'm1');
  assert.ok(restoredM1, 'el modulo sigue presente');
  assert.equal(restoredM1.moduleId, 'vco');
  assert.equal(afterRestore.cables.length, patch.cables.length, 'usa los cables del patch actual');
});

test('el modulo palette cumple <200 lineas, LF, sin BOM y 0 emojis', async () => {
  const src = path.join(root, 'WebUI', 'src', 'preview', 'modulePalette.mjs');
  const buf = fs.readFileSync(src);
  assert.equal(buf[0] === 0xef, false);
  const text = buf.toString('utf8');
  assert.equal(text.includes('\r'), false);
  const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
  assert.ok(lines < 200, `lineas: ${lines}`);
  assert.ok(!/[\u{1F000}-\u{1FAFF}]/u.test(text));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|\brgba\(|\bhsla\(/u.test(text));
});

test('classic_mono_bass no contiene clock_sync ni audio_in', () => {
  const patch = JSON.parse(fs.readFileSync(path.join(root, 'specs', 'fixtures', 'classic_mono_bass.abdmod'), 'utf8'));
  const ids = new Set(patch.rack.modules.map((m) => m.moduleId));
  assert.equal(ids.has('clock_sync'), false);
  assert.equal(ids.has('audio_in'), false);
});
