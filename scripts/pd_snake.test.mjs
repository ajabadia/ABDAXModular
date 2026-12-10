import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { pdBusOf, setSnakeAsBus } from '../WebUI/src/io/pdRouting.mjs';
import { PD_ALIASES, PD_PORTS } from '../WebUI/src/io/pdTables.mjs';

// `snake~` no es un modulo DSP: empaqueta senal multicanal (como documenta su ayuda en Pd). El
// bundle viaja por un cable `in -> out/sum/pick`, y ese cordon le da un nombre de bus, como s~/r~.
const catalog = new Map(fs.readdirSync(path.resolve('specs/modules'))
  .filter((f) => f.endsWith('.module.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.resolve('specs/modules', f), 'utf8')))
  .map((spec) => [spec.id, spec]));

const endpoints = (patch) => patch.cables.map((c) => `${c.from.instance}.${c.from.port}>${c.to.instance}.${c.to.port}`).sort();
const importPd = (lines) => importPdToAbdmod(['#N canvas 0 0 600 400 12;', ...lines].join('\n'), catalog);

test('snake~ in empaqueta y snake~ out extrae canal a canal', () => {
  const res = importPd([
    '#X obj 20 20 osc~ 440;',
    '#X obj 20 60 osc~ 220;',
    '#X obj 120 20 snake~ in 2;',
    '#X obj 220 20 snake~ out 2;',
    '#X obj 320 20 dac~;',
    '#X obj 320 80 dac~;',
    '#X connect 0 0 2 0;',
    '#X connect 1 0 2 1;',
    '#X connect 2 0 3 0;',
    '#X connect 3 0 4 0;',
    '#X connect 3 1 5 0;',
  ]);
  assert.deepEqual(res.unsupportedObjects, []);
  assert.deepEqual(res.ignoredObjects, []);
  assert.equal(res.patch.rack.modules.length, 4, 'solo los dos osc~ y los dos dac~');
  assert.deepEqual(endpoints(res.patch), ['vco_1.out>audio_out_1.in_l', 'vco_2.out>audio_out_2.in_l']);
});

test('snake~ sum suma todos los canales del bundle', () => {
  const res = importPd([
    '#X obj 20 20 osc~ 440;',
    '#X obj 20 60 osc~ 220;',
    '#X obj 120 20 snake~ in 2;',
    '#X obj 220 20 snake~ sum;',
    '#X obj 320 20 dac~;',
    '#X connect 0 0 2 0;',
    '#X connect 1 0 2 1;',
    '#X connect 2 0 3 0;',
    '#X connect 3 0 4 0;',
  ]);
  assert.deepEqual(endpoints(res.patch), ['pd_mixer_1.out>audio_out_1.in_l', 'vco_1.out>pd_mixer_1.in_1', 'vco_2.out>pd_mixer_1.in_2']);
});

test('snake~ pick y la cadena con snake~ split conservan los canales', () => {
  const pick = importPd([
    '#X obj 20 20 osc~ 440;',
    '#X obj 120 20 snake~ in;',
    '#X obj 220 20 snake~ pick;',
    '#X obj 320 20 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
    '#X connect 2 0 3 0;',
  ]);
  assert.deepEqual(endpoints(pick.patch), ['vco_1.out>audio_out_1.in_l']);
  const split = importPd([
    '#X obj 20 20 osc~ 440;',
    '#X obj 20 60 osc~ 220;',
    '#X obj 120 20 snake~ in 2;',
    '#X obj 220 20 snake~ split 1;',
    '#X obj 320 20 snake~ out 2;',
    '#X obj 420 20 dac~;',
    '#X obj 420 80 dac~;',
    '#X connect 0 0 2 0;',
    '#X connect 1 0 2 1;',
    '#X connect 2 0 3 0;',
    '#X connect 3 0 4 0;',
    '#X connect 4 0 5 0;',
    '#X connect 4 1 6 0;',
  ]);
  assert.deepEqual(endpoints(split.patch), ['vco_1.out>audio_out_1.in_l', 'vco_2.out>audio_out_2.in_l']);
});

test('dos bundles snake~ no se mezclan entre si', () => {
  const res = importPd([
    '#X obj 20 20 osc~ 440;',
    '#X obj 20 60 osc~ 220;',
    '#X obj 120 20 snake~ in;',
    '#X obj 120 60 snake~ in;',
    '#X obj 220 20 snake~ out;',
    '#X obj 220 60 snake~ out;',
    '#X obj 320 20 dac~;',
    '#X obj 320 80 dac~;',
    '#X connect 0 0 2 0;',
    '#X connect 1 0 3 0;',
    '#X connect 2 0 4 0;',
    '#X connect 3 0 5 0;',
    '#X connect 4 0 6 0;',
    '#X connect 5 0 7 0;',
  ]);
  assert.deepEqual(endpoints(res.patch), ['vco_1.out>audio_out_1.in_l', 'vco_2.out>audio_out_2.in_l']);
});

test('un bundle sin desempaquetar no entra en una entrada mono', () => {
  const res = importPd([
    '#X obj 20 20 osc~ 440;',
    '#X obj 120 20 snake~ in;',
    '#X obj 220 20 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
  ]);
  assert.deepEqual(res.patch.cables, []);
  assert.equal(res.dropped.busSource, 1);
});

test('setSnakeAsBus(false) deja snake~ como objeto normal y se puede volver atras', () => {
  try {
    setSnakeAsBus(false);
    assert.equal(pdBusOf({ type: 'snake~', args: ['in'] }), null);
    assert.deepEqual(pdBusOf({ type: 's~', args: ['bus'] }), { dir: 'send', name: 'bus' });
  } finally {
    setSnakeAsBus(true);
  }
  assert.deepEqual(pdBusOf({ type: 'snake~', args: ['in'] }), { dir: 'snake', kind: 'in' });
});

test('snake~ es bus por defecto `in`, no alias ni objeto ignorado', () => {
  assert.deepEqual(pdBusOf({ type: 'snake~', args: ['out'] }), { dir: 'snake', kind: 'out' });
  assert.deepEqual(pdBusOf({ type: 'snake~', args: ['2'] }), { dir: 'snake', kind: 'in' });
  assert.deepEqual(pdBusOf({ type: 'snake~', args: [] }), { dir: 'snake', kind: 'in' });
  assert.equal(PD_ALIASES['snake~'], undefined);
  assert.equal(PD_PORTS.matrix_mixer_4x4, undefined);
});
