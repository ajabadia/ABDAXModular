import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HistoryManager } from '../WebUI/src/preview/historyManager.mjs';
import { PatchCableManager } from '../WebUI/src/rack-kit/cables/patchCableManager.mjs';
import { installSharedStubs } from './lib/testSharedStubs.mjs';

installSharedStubs();
const { reorderModules } = await import('../WebUI/src/preview/moduleReorder.mjs');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('reorderModules mueve de izquierda a derecha y de derecha a izquierda preservando metadatos', () => {
  const mods = [
    { instanceId: 'm1', moduleId: 'midi_cv', params: { p: 1 }, skin: 'moog' },
    { instanceId: 'v1', moduleId: 'vco', params: { p: 2 }, skin: 'doepfer' },
    { instanceId: 'f1', moduleId: 'vcf', params: { p: 3 }, skin: 'inherit' },
    { instanceId: 'a1', moduleId: 'audio_out', params: { p: 4 }, skin: 'moog' },
  ];

  const moveRight = reorderModules(mods, 'm1', 'f1', true);
  assert.deepEqual(moveRight.map((m) => m.instanceId), ['v1', 'f1', 'm1', 'a1']);
  assert.deepEqual(moveRight[2].params, { p: 1 });

  const moveLeft = reorderModules(moveRight, 'a1', 'v1', false);
  assert.deepEqual(moveLeft.map((m) => m.instanceId), ['a1', 'v1', 'f1', 'm1']);

  const noop = reorderModules(mods, 'v1', 'missing', false);
  assert.deepEqual(noop.map((m) => m.instanceId), ['m1', 'v1', 'f1', 'a1']);
});

test('reordenamiento integra con HistoryManager Undo y Redo', () => {
  const h = new HistoryManager();
  const base = [{ instanceId: 'a' }, { instanceId: 'b' }, { instanceId: 'c' }];
  h.init({ rack: { modules: base }, cables: [] });

  const moved = reorderModules(base, 'a', 'c', true);
  h.push({ rack: { modules: moved }, cables: [] }, 'mover a', { nowMs: 100 });

  assert.deepEqual(h.undo().state.rack.modules.map((m) => m.instanceId), ['a', 'b', 'c']);
  assert.deepEqual(h.redo().state.rack.modules.map((m) => m.instanceId), ['b', 'c', 'a']);
});

test('PatchCableManager.setSignalVisible alterna visibilidad por tipo de senal sin borrar cables', () => {
  const mgr = new PatchCableManager();
  const portTypes = new Map([['v1.out', 'audio'], ['e1.env', 'cv'], ['m1.gate', 'gate']]);
  mgr.loadInitialState([
    { from: { instance: 'v1', port: 'out' }, to: { instance: 'f1', port: 'in' } },
    { from: { instance: 'e1', port: 'env' }, to: { instance: 'f1', port: 'cut' } },
    { from: { instance: 'm1', port: 'gate' }, to: { instance: 'e1', port: 'gate' } },
  ], portTypes);

  mgr.setSignalVisible('cv', false);
  assert.equal(mgr.hiddenTypes.has('cv'), true);
  assert.equal(mgr.hiddenTypes.has('audio'), false);
  assert.equal(mgr.getCableCount(), 3);

  mgr.setSignalVisible(['gate', 'trig', 'clock'], false);
  assert.equal(mgr.hiddenTypes.has('gate'), true);
  assert.equal(mgr.hiddenTypes.has('trig'), true);

  mgr.setSignalVisible('cv', true);
  assert.equal(mgr.hiddenTypes.has('cv'), false);
});

test('moduleReorder.mjs cumple <200 lineas, LF, sin BOM, 0 emojis y 0 __JUCE__', () => {
  const rel = 'WebUI/src/preview/moduleReorder.mjs';
  const buf = fs.readFileSync(path.join(root, rel));
  assert.equal(buf[0] === 0xef, false);
  const text = buf.toString('utf8');
  assert.equal(text.includes('\r'), false);
  const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
  assert.ok(lines < 200, `lineas: ${lines}`);
  assert.equal(/[\u{1F000}-\u{1FAFF}]/u.test(text), false);
  assert.equal(text.includes('__JUCE__'), false);
});
