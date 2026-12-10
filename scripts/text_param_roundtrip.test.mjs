// Viaje completo del parametro de texto de expr_audio: payload de wasm, SET_TEXT_PARAM y buffer fijo del worklet.
// Uso: node --test scripts/text_param_roundtrip.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { TEXT_PARAM_KEY_TO_ID, buildSyncGraphPayload } from '../WebUI/src/preview/wasmSync.mjs';
import { BridgeWasm } from '../WebUI/src/bridge/BridgeWasm.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workletFile = path.join(root, 'WebUI', 'src', 'wasm', 'abdmWorklet.js');
const TEXT_PARAM_BYTES = 1025;

async function loadWorklet() {
  globalThis.sampleRate = 48000;
  let Registered = null;
  globalThis.AudioWorkletProcessor = class { constructor() { this.port = { postMessage() {}, onmessage: null }; } };
  globalThis.registerProcessor = (_name, ctor) => { Registered = ctor; };
  await import(`${pathToFileURL(workletFile).href}?v=${Date.now()}`);
  assert.ok(Registered, 'abdmWorklet.js debe registrar el processor');
  return Registered;
}

test('TEXT_PARAM_KEY_TO_ID ya no esta vacio: expone la formula de expr_audio', () => {
  const spec = JSON.parse(fs.readFileSync(path.join(root, 'specs', 'modules', 'expr_audio.module.json'), 'utf8'));
  const expected = Object.entries(spec.params).filter(([, param]) => param.type === 'text').map(([name]) => `expr_audio_${name}`);
  assert.deepEqual(Object.keys(TEXT_PARAM_KEY_TO_ID), expected);
  assert.equal(TEXT_PARAM_KEY_TO_ID.expr_audio_formula, 1);
});

test('el payload de wasm lleva la formula entera, sin compilar y fuera de los floats', () => {
  const formula = `sin(t) * ${'9'.repeat(1100)}`;
  const modules = [{ instanceId: 'fx_1', moduleId: 'expr_audio', params: {}, textParams: { formula } }];
  const payload = buildSyncGraphPayload({ modules, cables: [] });
  assert.deepEqual(payload.params, [], 'el texto no entra en el payload de floats');
  assert.equal(payload.textParams.length, 1);
  const [entry] = payload.textParams;
  assert.deepEqual(Object.keys(entry).sort(), ['instanceKey', 'text', 'textParamId']);
  assert.ok(entry.instanceKey > 0, 'el texto viaja con la clave de la instancia');
  assert.equal(entry.textParamId, 1);
  assert.equal(entry.text, formula, 'el payload no recorta el texto');
});

test('BridgeWasm manda SET_TEXT_PARAM con numeros y texto', () => {
  const sent = [];
  const bridge = Object.create(BridgeWasm.prototype);
  bridge.node = { port: { postMessage: (message) => sent.push(message) } };
  bridge.setTextParam('7', '1', 42);
  assert.deepEqual(sent, [{ type: 'SET_TEXT_PARAM', instanceKey: 7, textParamId: 1, text: '42' }]);
});

test('el worklet copia el texto al buffer fijo y lo trunca a 1024 bytes con NUL', async () => {
  const Processor = await loadWorklet();
  const buffer = new ArrayBuffer(8192);
  const seen = [];
  const proc = new Processor();
  proc.isReady = true;
  proc.textParamPtr = 1024;
  proc.HEAPU8 = new Uint8Array(buffer);
  proc.wasm = { memory: { buffer }, abdm_set_text_param: (key, id, ptr) => seen.push({ key, id, ptr }) };

  proc.handleMessage({ type: 'SET_TEXT_PARAM', instanceKey: 7, textParamId: 1, text: 'x'.repeat(4000) });
  assert.deepEqual(seen, [{ key: 7, id: 1, ptr: 1024 }], 'el puntero del buffer fijo llega al ABI');
  const bytes = new Uint8Array(buffer, 1024, TEXT_PARAM_BYTES);
  assert.equal(bytes[TEXT_PARAM_BYTES - 1], 0, 'NUL final');
  assert.equal(bytes.subarray(0, TEXT_PARAM_BYTES - 1).every((byte) => byte === 0x78), true, 'se copian 1024 bytes');

  proc.handleMessage({ type: 'SET_TEXT_PARAM', instanceKey: 7, textParamId: 1, text: 'a+b' });
  const text = new TextDecoder().decode(new Uint8Array(buffer, 1024, TEXT_PARAM_BYTES)).split('\0')[0];
  assert.equal(text, 'a+b', 'un texto corto reemplaza al anterior y cierra en NUL');
  assert.equal(/\b(eval|new Function)\s*\(/.test(fs.readFileSync(workletFile, 'utf8')), false, 'el worklet no evalua la formula');
});
