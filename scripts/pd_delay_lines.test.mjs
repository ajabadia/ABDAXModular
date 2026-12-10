// Lineas de delay de Pd: un `delwrite~` con nombre y sus lectores forman una sola linea.
// El importador deja un delay por linea, usa el lector principal y avisa de los taps extra.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';
import { planDelayLines, delayTimeParam, isDelayObject } from '../WebUI/src/io/pdDelayLines.mjs';

const catalog = new Map(fs.readdirSync(path.resolve('specs/modules'))
  .filter((f) => f.endsWith('.module.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.resolve('specs/modules', f), 'utf8')))
  .map((spec) => [spec.id, spec]));
const canvas = (...lines) => ['#N canvas 0 0 600 400 12;', ...lines].join('\n');
const ids = (res) => res.patch.rack.modules.map((m) => m.moduleId);

test('agrupa lectores por nombre de linea y deja el primero como principal', () => {
  const objects = [
    { index: 0, type: 'delwrite~', args: ['line', '500'] },
    { index: 1, type: 'delread~', args: ['line', '120'] },
    { index: 2, type: 'delread4~', args: ['line'] },
    { index: 3, type: 'delread~', args: ['otra', '40'] },
  ];
  const { lines, extra } = planDelayLines(objects);
  assert.deepEqual([...lines.keys()], ['line']);
  assert.equal(lines.get('line').primary.index, 1);
  assert.deepEqual(lines.get('line').taps.map((tap) => tap.index), [2]);
  assert.deepEqual(extra, [{ name: 'line', type: 'delread4~' }]);
  assert.equal(lines.has('otra'), false, 'un lector sin escritor no forma linea');
  assert.equal(isDelayObject({ type: 'delwrite~' }), true);
  assert.equal(isDelayObject({ type: 'delread~' }), true);
  assert.equal(isDelayObject({ type: 'osc~' }), false);
});

test('el tiempo del tap en ms pasa al parametro time (0..1 = 1 s)', () => {
  assert.equal(delayTimeParam({ args: ['line', '250'] }), 0.25);
  assert.equal(delayTimeParam({ args: ['line', '1500'] }), 1);
  assert.equal(delayTimeParam({ args: ['line'] }), undefined);
});

test('dos lectores de la misma linea dejan un delay y un aviso por tap extra', () => {
  const res = importPdToAbdmod(canvas(
    '#X obj 20 20 osc~ 440;',
    '#X obj 20 60 delwrite~ echo 500;',
    '#X obj 120 20 delread~ echo 200;',
    '#X obj 120 60 delread~ echo 400;',
    '#X obj 240 20 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 2 0 4 0;',
    '#X connect 3 0 4 1;',
  ), catalog);
  assert.deepEqual(ids(res), ['vco', 'bbd_delay_mn3207', 'audio_out']);
  assert.deepEqual(res.patch.rack.modules[1].params, { time: 0.2 });
  assert.deepEqual(res.patch.cables.map((c) => `${c.from.port}>${c.to.port}`), ['out>in', 'out>in_l']);
  assert.deepEqual(res.warnings, ['linea de delay echo: delread~ sin puerto equivalente']);
  assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true);
});

test('un escritor sin lector no crea un delay vacio', () => {
  const res = importPdToAbdmod(canvas('#X obj 20 20 osc~ 440;', '#X obj 20 60 delwrite~ solo 500;', '#X connect 0 0 1 0;'), catalog);
  assert.deepEqual(ids(res), ['vco']);
  assert.deepEqual(res.warnings, ['linea de delay solo: delwrite~ sin puerto equivalente']);
});
