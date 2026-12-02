import test from 'node:test';
import assert from 'node:assert/strict';
import { HistoryManager } from '../WebUI/src/preview/historyManager.mjs';

test('push, undo, redo fluyen en secuencia', () => {
  const h = new HistoryManager();
  h.init({ a: 1 });
  assert.ok(h.getStatus().canUndo === false, 'sin undo al inicio');
  assert.equal(h.undo(), null, 'undo sobre pila vacia');

  h.push({ a: 2 }, 'increment', { nowMs: 1 });
  h.push({ a: 3 }, 'increment', { nowMs: 2 });
  assert.equal(h.getStatus().undoCount, 2);

  const u1 = h.undo();
  assert.equal(u1.label, 'increment');
  assert.deepEqual(u1.state, { a: 2 });

  const u2 = h.undo();
  assert.deepEqual(u2.state, { a: 1 });

  const r1 = h.redo();
  assert.deepEqual(r1.state, { a: 2 });
  assert.equal(h.getStatus().redoCount, 1);
});

test('el limite de pila recorta los pasos mas viejos', () => {
  const h = new HistoryManager({ maxSteps: 3 });
  h.init({ a: 0 });
  for (let i = 1; i <= 5; i++) h.push({ a: i }, `step ${i}`);
  assert.equal(h.getStatus().undoCount, 3);
  h.undo();
  h.undo();
  h.undo();
  assert.deepEqual(h.current.raw ? JSON.parse(h.current.raw) : null, { a: 2 });
});

test('el coalescing de knob agrupa un gesto continuo en un solo paso', () => {
  const h = new HistoryManager({ coalesceMs: 200 });
  h.init({ v: 0 });
  h.beginGesture('knob-gain');
  h.push({ v: 1 }, 'knob gain', { coalesceKey: 'knob-gain', nowMs: 100 });
  h.push({ v: 2 }, 'knob gain', { coalesceKey: 'knob-gain', nowMs: 150 });
  h.push({ v: 3 }, 'knob gain', { coalesceKey: 'knob-gain', nowMs: 180 });
  h.commitGesture();
  assert.equal(h.getStatus().undoCount, 1, 'solo un paso despues de coalescing');
  const u = h.undo();
  assert.deepEqual(u.state, { v: 0 });
});

test('restaura un modulo borrado junto con sus cables conectados', () => {
  const h = new HistoryManager();
  const patch = {
    rack: { modules: [] },
    cables: [],
  };
  const snapshot = h.captureModuleSnapshot({ instanceId: 'm1', moduleId: 'vco', row: 0, hpPos: 0, params: {} });
  const restored = h.restoreModuleAndCables(patch, 'm1', snapshot);
  assert.equal(restored.rack.modules.length, 1, 'el modulo restaurado se anade al patch');
  assert.equal(restored.rack.modules[0].instanceId, 'm1');
  assert.equal(restored.cables.length, 0, 'no hay cables porque el modulo no estaba conectado');

  const patch2 = {
    rack: { modules: [{ instanceId: 'm1', moduleId: 'vco', row: 0, hpPos: 0, params: {} }] },
    cables: [
      { id: 'c1', from: { instance: 'm1', port: 'out' }, to: { instance: 'm2', port: 'in_1' } },
      { id: 'c2', from: { instance: 'm3', port: 'out' }, to: { instance: 'm1', port: 'in_1' } },
    ],
  };
  const restored2 = h.restoreModuleAndCables(patch2, 'm1');
  assert.equal(restored2.rack.modules.length, 1);
  assert.equal(restored2.rack.modules[0].instanceId, 'm1');
  assert.equal(restored2.cables.length, 2, 'el modulo ya existe y sus cables siguen presentes');
  assert.equal(restored2.cables[0].id, 'c1');
  assert.equal(restored2.cables[1].id, 'c2');

  const patch3 = {
    rack: { modules: [{ instanceId: 'm1', moduleId: 'vco', row: 0, hpPos: 0, params: {} }] },
    cables: [],
  };
  const restored3 = h.restoreModuleAndCables(patch3, 'm1');
  assert.equal(restored3.rack.modules.length, 1, 'el modulo ya existia, no se duplica');
  assert.equal(restored3.rack.modules[0].instanceId, 'm1');
});

test('el flujo A/B Compare permite alternar y copiar A en B', () => {
  const h = new HistoryManager();
  h.init({ v: 0 });
  h.push({ v: 1 }, 'a', { nowMs: 1 });
  h.captureSnapshot({ v: 2 });
  assert.equal(h.activeSlot, 'A');
  assert.ok(h.getStatus().hasCompareB === false, 'captureSnapshot restablece B a vacio');
  assert.ok(h.switchSlot('B') === null, 'B vacio no devuelve estado');

  h.push({ v: 3 }, 'b', { nowMs: 2 });
  assert.equal(h.getStatus().activeSlot, 'A');
  assert.ok(h.getStatus().hasCompareB === false, 'push solo actualiza la ranura activa (A)');

  h.copyAtoB();
  assert.ok(h.getStatus().hasCompareB);
  assert.equal(h.activeSlot, 'B');
  const bState = h.switchSlot('B');
  assert.ok(bState !== null);
  assert.deepEqual(bState.state, { v: 3 });

  h.copyAtoB();
  assert.ok(h.getStatus().hasCompareB);
  const bState2 = h.switchSlot('B');
  assert.ok(bState2 !== null);
  assert.deepEqual(bState2.state, { v: 3 });
  assert.equal(h.activeSlot, 'B');
});

test('el archivo cumple < 200 lineas, LF, sin BOM y 0 emojis', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const here = path.dirname(fileURLToPath(import.meta.url));
  const src = path.join(here, '..', 'WebUI', 'src', 'preview', 'historyManager.mjs');
  const buf = fs.readFileSync(src);
  assert.equal(buf[0] === 0xef, false, 'BOM detectado');
  const text = buf.toString('utf8');
  assert.equal(text.includes('\r'), false, 'CRLF detectado');
  const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
  assert.ok(lines < 200, `lineas: ${lines}`);
  assert.ok(!/[\u{1F000}-\u{1FAFF}]/u.test(text), 'emoji detectado');
});
