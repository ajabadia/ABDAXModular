import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';

const catalog = new Map(fs.readdirSync(path.resolve('specs/modules'))
  .filter((f) => f.endsWith('.module.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.resolve('specs/modules', f), 'utf8')))
  .map((spec) => [spec.id, spec]));

// Un bus de senal por nombre (`s~`/`r~`) y un bus de suma con dos `throw~` y un `catch~`.
const pd = [
  '#N canvas 0 0 800 500 12;',
  '#X obj 10 10 osc~ 440;', '#X obj 10 40 s~ busA;',
  '#X obj 10 70 r~ busA;', '#X obj 10 100 *~ 0.5;', '#X obj 10 130 dac~;',
  '#X obj 10 160 osc~ 220;', '#X obj 10 190 throw~ sumB;',
  '#X obj 10 220 osc~ 110;', '#X obj 10 250 throw~ sumB;',
  '#X obj 10 280 catch~ sumB;', '#X obj 10 310 *~ 0.5;', '#X obj 10 340 dac~;',
  '#X connect 0 0 1 0;', '#X connect 2 0 3 0;', '#X connect 3 0 4 0;',
  '#X connect 5 0 6 0;', '#X connect 7 0 8 0;', '#X connect 9 0 10 0;',
  '#X connect 10 0 11 0;',
].join('\n');

test('busLinks cuenta cada enlace de bus y coincide con los cables resueltos', () => {
  const res = importPdToAbdmod(pd, catalog);
  // r~ de busA recibe de un s~; catch~ de sumB recibe de dos throw~: 1 + 2 enlaces.
  assert.equal(res.busLinks, 3);

  const busSources = ['vco_1', 'vco_2', 'vco_3'];
  const busCables = res.patch.cables.filter((c) => busSources.includes(c.from.instance));
  assert.equal(busCables.length, res.busLinks, 'cada enlace debe producir un cable de bus');

  // Los buses no son modulos: solo los siete objetos del patch, mas el mixer que suma los dos throw~.
  assert.deepEqual(res.patch.rack.modules.map((m) => m.moduleId),
    ['vco', 'vca', 'audio_out', 'vco', 'vco', 'vca', 'audio_out', 'mixer']);
  const mixer = res.patch.rack.modules.find((m) => m.instanceId === 'pd_mixer_1');
  assert.ok(mixer, 'los dos throw~ al mismo catch~ se suman con un mixer');

  // Un throw~ directo al catch~ y los dos del mixer; el s~/r~ llega al primer *~.
  assert.deepEqual(busCables.map((c) => `${c.from.instance}>${c.to.instance}`).sort(),
    ['vco_1>vca_1', 'vco_2>pd_mixer_1', 'vco_3>pd_mixer_1']);
  assert.deepEqual(busCables.find((c) => c.from.instance === 'vco_1').to, { instance: 'vca_1', port: 'in' });

  assert.deepEqual(res.unsupportedObjects, []);
  assert.deepEqual(res.warnings, []);
  assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true);
});
