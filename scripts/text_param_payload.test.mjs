// Payload de texto del wasm: tabla TextParamId, payload y copia en el worklet.
// Uso: node --test scripts/text_param_payload.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TEXT_PARAM_KEY_TO_ID,
  buildSyncGraphPayload,
  getTextParamEnumId,
} from '../WebUI/src/preview/wasmSync.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workletFile = path.join(root, 'WebUI', 'src', 'wasm', 'abdmWorklet.js');

test('TEXT_PARAM_KEY_TO_ID tiene paridad con TextParamId', () => {
  const header = fs.readFileSync(path.join(root, 'Source', 'Generated', 'ModuleSpecs.gen.h'), 'utf8');
  const m = header.match(/enum class TextParamId\s*:\s*std::uint16_t\s*\{([\s\S]*?)\};/);
  assert.ok(m, 'ModuleSpecs.gen.h debe declarar enum class TextParamId');
  const cpp = new Map();
  for (const line of m[1].split('\n')) {
    const item = line.trim().match(/^([a-z0-9_]+)\s*=\s*(\d+),?$/);
    if (item && item[1] !== 'none') cpp.set(item[1], Number(item[2]));
  }
  assert.equal(Object.keys(TEXT_PARAM_KEY_TO_ID).length, cpp.size);
  for (const [key, val] of cpp) {
    assert.equal(TEXT_PARAM_KEY_TO_ID[key], val, `Mismatch TextParamId ${key}`);
  }
  assert.equal(getTextParamEnumId('no_existe', 'formula'), 0, 'un texto sin equivalente no llega al motor');
});

test('el payload lleva el texto aparte de los floats y se degrada sin tabla', () => {
  const modules = [{ instanceId: 'vco_1', moduleId: 'vco', params: {}, textParams: { formula: '$v1' } }];
  const payload = buildSyncGraphPayload({ modules, cables: [] });
  assert.deepEqual(payload.textParams, [], 'sin TextParamId no se envia texto');
  assert.equal(payload.params.length, 0, 'el texto no entra en el payload de floats');
});

test('abdmWorklet.js copia SET_TEXT_PARAM a un buffer fijo sin compilar formulas', () => {
  const worklet = fs.readFileSync(workletFile, 'utf8');
  assert.ok(worklet.includes("data.type === 'SET_TEXT_PARAM'"));
  assert.ok(worklet.includes('d.textParams'), 'SET_TEXT_PARAM debe reaplicarse al hacer SYNC_GRAPH');
  assert.ok(worklet.includes('abdm_set_text_param'), 'el worklet debe llamar a abdm_set_text_param');
  assert.ok(worklet.includes('this.textParamPtr = this.wasm.malloc(TEXT_PARAM_BYTES)'), 'buffer fijo reservado una vez');
  // AudioWorkletGlobalScope no tiene TextEncoder: la copia UTF-8 se hace a mano en el heap.
  assert.equal(worklet.includes('new TextEncoder()'), false, 'el worklet no puede usar TextEncoder');
  assert.ok(worklet.includes('0xc0 | (cp >> 6)'), 'el texto viaja como UTF-8 escrito a mano');
});
