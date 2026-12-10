import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePdText } from '../WebUI/src/io/pdParse.mjs';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = new Map(fs.readdirSync(path.join(root, 'specs', 'modules'))
  .filter((f) => f.endsWith('.module.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(root, 'specs', 'modules', f), 'utf8')))
  .map((spec) => [spec.id, spec]));

const patchText = (...lines) => `#N canvas 0 0 800 500 12;\n${lines.join('\n')}\n`;

test('una coma pegada al nombre de la caja no cambia la clase ni los indices de #X connect', () => {
  const text = patchText('#X obj 10 10 rev2~, f 27;', '#X obj 10 100 dac~;', '#X connect 0 0 1 0;');
  const parsed = parsePdText(text);
  assert.deepEqual(parsed.objects.map((o) => o.type), ['rev2~', 'dac~']);
  assert.deepEqual(parsed.connects, [{ srcObj: 0, srcOut: 0, dstObj: 1, dstIn: 0 }]);

  const res = importPdToAbdmod(text, catalog);
  assert.deepEqual(res.patch.rack.modules.map((m) => m.moduleId), ['reverb_fdn', 'audio_out']);
  assert.equal(res.patch.cables.length, 1);
  assert.deepEqual(res.patch.cables[0].from, { instance: 'reverb_fdn_1', port: 'out_l' });
  assert.deepEqual(res.unsupportedObjects, []);
  assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true);
});

test('vcf~, y adc~, tambien resuelven al modulo canonico', () => {
  const text = patchText('#X obj 10 10 vcf~, 1 2;', '#X obj 10 60 adc~, 1;');
  const res = importPdToAbdmod(text, catalog);
  assert.deepEqual(res.patch.rack.modules.map((m) => m.moduleId), ['vcf', 'audio_in']);
  assert.deepEqual(res.unsupportedObjects, []);
});

test('mtof~, ftom~ y bang~ resuelven al conversor y al reloj sin objetos sin mapear', () => {
  const text = patchText('#X obj 10 10 mtof~;', '#X obj 10 60 ftom~;', '#X obj 10 110 bang~;');
  const res = importPdToAbdmod(text, catalog);
  assert.deepEqual(res.patch.rack.modules.map((m) => m.moduleId), ['signal_conv', 'signal_conv', 'clock_sync']);
  assert.deepEqual(res.unsupportedObjects, []);
  assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true);
});

// `slop~` es el limitador de pendiente de Pd Vanilla, la misma funcion que `slewlim~`.
test('slop~ y su variante con coma resuelven a slew_limiter', () => {
  const text = patchText('#X obj 10 10 slop~, f 7;', '#X obj 10 60 slop~;');
  const res = importPdToAbdmod(text, catalog);
  assert.deepEqual(res.patch.rack.modules.map((m) => m.moduleId), ['slew_limiter', 'slew_limiter']);
  assert.deepEqual(res.unsupportedObjects, []);
});

// `/~` comparte modulo con `-~`, pero su salida canonica es el cociente, no el producto.
test('/~ usa math_ops y cablea su salida al puerto div', () => {
  const text = patchText('#X obj 10 10 /~;', '#X obj 10 60 dac~;', '#X connect 0 0 1 0;');
  const res = importPdToAbdmod(text, catalog);
  assert.deepEqual(res.patch.rack.modules.map((m) => m.moduleId), ['math_ops', 'audio_out']);
  assert.deepEqual(res.patch.cables[0].from, { instance: 'math_ops_1', port: 'div' });
  assert.deepEqual(res.unsupportedObjects, []);
});
