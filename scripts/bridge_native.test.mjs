import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BridgeNative } from '../WebUI/src/bridge/BridgeNative.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const createMockJuceWindow = () => {
  const emitted = [];
  const listeners = new Map();
  return {
    emitted,
    dispatchFromNative(eventId, payload) {
      const set = listeners.get(eventId);
      if (!set) return;
      for (const cb of set) cb(payload);
    },
    __JUCE__: {
      initialisationData: { __juce__functions: ['abdmLoadWorkingDirModules'] },
      backend: {
        emitEvent(eventId, payload) {
          emitted.push({ eventId, payload });
        },
        addEventListener(eventId, cb) {
          if (!listeners.has(eventId)) listeners.set(eventId, new Set());
          listeners.get(eventId).add(cb);
        },
        removeEventListener(eventId, cb) {
          listeners.get(eventId)?.delete(cb);
        },
      },
    },
  };
};

test('BridgeNative detecta __JUCE__.backend y envia abdmEvent completos', async () => {
  assert.equal(BridgeNative.isAvailable(null), false);
  const win = createMockJuceWindow();
  assert.equal(BridgeNative.isAvailable(win), true);

  const bridge = new BridgeNative(win);
  await bridge.start();
  bridge.noteOn(48, 0.9);
  bridge.noteOff(48);
  bridge.setParam(4, 29, 880.5);
  bridge.syncGraph({ nodes: [{ instanceKey: 1, moduleIdEnum: 5 }], wires: [], params: [], audioInKey: 0, audioOutKey: 8 });
  bridge.setDiagnostic440(true);
  bridge.pitchBend(-0.5);
  bridge.modWheel(0.75);
  bridge.panic();

  assert.deepEqual(win.emitted[0], { eventId: 'abdmEvent', payload: { type: 'uiReady' } });
  assert.deepEqual(win.emitted[1], { eventId: 'abdmEvent', payload: { type: 'noteOn', note: 48, velocity: 0.9 } });
  assert.deepEqual(win.emitted[2], { eventId: 'abdmEvent', payload: { type: 'noteOff', note: 48 } });
  assert.deepEqual(win.emitted[3], { eventId: 'abdmEvent', payload: { type: 'setParam', instanceKey: 4, paramId: 29, value: 880.5 } });
  assert.equal(win.emitted[4].payload.type, 'syncGraph');
  assert.equal(win.emitted[4].payload.audioOutKey, 8);
  assert.deepEqual(win.emitted[5], { eventId: 'abdmEvent', payload: { type: 'setDiagnostic440', enabled: true } });
  assert.deepEqual(win.emitted[6], { eventId: 'abdmEvent', payload: { type: 'pitchBend', value: -0.5 } });
  assert.deepEqual(win.emitted[7], { eventId: 'abdmEvent', payload: { type: 'modWheel', value: 0.75 } });
  assert.deepEqual(win.emitted[8], { eventId: 'abdmEvent', payload: { type: 'allNotesOff' } });
  bridge.dispose();
});

test('BridgeNative recibe hostInfo y telemetry desde onNativeTelemetry', async () => {
  const win = createMockJuceWindow();
  const bridge = new BridgeNative(win);
  let gotHost = null;
  let gotTel = null;
  bridge.onHostInfo((info) => { gotHost = info; });
  bridge.onTelemetry((tel) => { gotTel = tel; });

  await bridge.start();
  win.dispatchFromNative('onNativeTelemetry', {
    type: 'hostInfo',
    mode: 'native',
    standalone: false,
    sampleRate: 96000,
    apvtsMacros: 20,
  });
  win.dispatchFromNative('onNativeTelemetry', {
    type: 'telemetry',
    rms: 0.25,
    scope: [0, 0.5, -0.5],
  });

  assert.equal(gotHost?.sampleRate, 96000);
  assert.equal(gotHost?.standalone, false);
  assert.equal(gotTel?.rms, 0.25);
  assert.ok(gotTel?.scope instanceof Float32Array);
  assert.equal(gotTel?.scope.length, 3);
  bridge.dispose();
});

test('BridgeNative sincroniza systemSettings y chooseWorkingDir', async () => {
  const win = createMockJuceWindow();
  const bridge = new BridgeNative(win);
  let synced = null;
  bridge.onSystemSettings((s) => { synced = s; });

  await bridge.start();
  bridge.updateSystemSettings({ workingDirectory: 'D:/Audio/ABD', locale: 'en', colorScheme: 'light' });
  bridge.chooseWorkingDir();

  win.dispatchFromNative('onNativeTelemetry', {
    type: 'systemSettings',
    workingDirectory: 'D:/Audio/Picked',
    locale: 'es',
    colorScheme: 'dark',
  });

  assert.equal(win.emitted[1]?.payload?.type, 'updateSystemSettings');
  assert.equal(win.emitted[1]?.payload?.workingDirectory, 'D:/Audio/ABD');
  assert.equal(win.emitted[2]?.payload?.type, 'chooseWorkingDir');
  assert.deepEqual(synced, { workingDirectory: 'D:/Audio/Picked', locale: 'es', colorScheme: 'dark' });
  bridge.dispose();
});

test('loadWorkingDirModules invoca la NativeFunction de JUCE y resuelve su resultado', async () => {
  const win = createMockJuceWindow();
  const bridge = new BridgeNative(win);
  const pending = bridge.loadWorkingDirModules('D:/ABD');

  const invoke = win.emitted.at(-1);
  assert.equal(invoke.eventId, '__juce__invoke', 'debe usar el protocolo de NativeFunction de JUCE');
  assert.equal(invoke.payload.name, 'abdmLoadWorkingDirModules');
  assert.deepEqual(invoke.payload.params, ['D:/ABD']);

  // Una respuesta de otra invocacion se ignora.
  win.dispatchFromNative('__juce__complete', { promiseId: invoke.payload.resultId + 1, result: { ok: false } });
  win.dispatchFromNative('__juce__complete', { promiseId: invoke.payload.resultId, result: { ok: true, modules: [{ spec: { id: 'custom_lfo' } }] } });
  assert.deepEqual(await pending, { ok: true, modules: [{ spec: { id: 'custom_lfo' } }] });
  bridge.dispose();
});

test('loadWorkingDirModules devuelve null si la NativeFunction no esta registrada', async () => {
  assert.equal(await new BridgeNative({}).loadWorkingDirModules('D:/ABD'), null);
  const win = createMockJuceWindow();
  win.__JUCE__.initialisationData.__juce__functions = ['otraCosa'];
  const bridge = new BridgeNative(win);
  assert.equal(await bridge.loadWorkingDirModules('D:/ABD'), null);
  assert.equal(win.emitted.length, 0, 'no debe emitir una invocacion que nadie contestaria');
});

test('BridgeNative.mjs cumple <200 lineas, LF, sin BOM, 0 emojis y 0 colores literales', () => {
  for (const rel of ['WebUI/src/bridge/BridgeNative.mjs', 'WebUI/src/bridge/BridgeWasm.mjs', 'WebUI/src/ui/abdmSettingsModal.mjs']) {
    const buf = fs.readFileSync(path.join(root, rel));
    assert.equal(buf[0] === 0xef, false, rel);
    const text = buf.toString('utf8');
    assert.equal(text.includes('\r'), false, rel);
    const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
    assert.ok(lines < 200, `${rel} lineas: ${lines}`);
    assert.equal(/[\u{1F000}-\u{1FAFF}]/u.test(text), false, rel);
    assert.equal(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/u.test(text), false, rel);
  }
});
