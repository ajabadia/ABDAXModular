import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { exportPatchText, parseAndValidateAbdmod, serializeAbdmod } from '../WebUI/src/io/patchSerializer.mjs';

const loadCatalog = () => {
  const map = new Map();
  for (const f of fs.readdirSync(path.resolve('specs/modules')).filter((x) => x.endsWith('.module.json'))) {
    const spec = JSON.parse(fs.readFileSync(path.resolve('specs/modules', f), 'utf8'));
    map.set(spec.id, spec);
  }
  return map;
};
const catalog = loadCatalog();
const canvas = (...lines) => ['#N canvas 0 0 600 400 12;', ...lines].join('\n');
const moduleIds = (patch) => patch.rack.modules.map((m) => m.moduleId);

test('una linea delwrite~/delread~ se importa como un unico delay mono', () => {
  // El escritor aporta la entrada y el lector principal la salida; el tiempo del tap va al
  // parametro `time` (250 ms -> 0.25) porque el delay lo mide de 0 a 1 s.
  const res = importPdToAbdmod(canvas(
    '#X obj 20 20 osc~ 440;',
    '#X obj 20 60 delwrite~ line 500;',
    '#X obj 120 60 delread~ line 250;',
    '#X obj 220 60 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 2 0 3 0;',
  ), catalog);
  assert.deepEqual(moduleIds(res.patch), ['vco', 'bbd_delay_mn3207', 'audio_out']);
  assert.deepEqual(res.unsupportedObjects, []);
  assert.deepEqual(res.patch.cables.map((c) => `${c.from.port}>${c.to.port}`), ['out>in', 'out>in_l']);
  const delay = res.patch.rack.modules.find((m) => m.moduleId === 'bbd_delay_mn3207');
  assert.equal(delay.params.time, 0.25);
  assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true);
});

test('delay~ sigue siendo el objeto canonico de bbd_delay', () => {
  const res = importPdToAbdmod(canvas('#X obj 20 20 delay~;'), catalog);
  assert.deepEqual(moduleIds(res.patch), ['bbd_delay_mn3207']);
  assert.deepEqual(res.unsupportedObjects, []);
});

test('tape_delay exporta como delwrite~ sin argumentos y vuelve a importarse', () => {
  const patch = serializeAbdmod({
    metadata: { name: 'Tape roundtrip' },
    modules: [
      { instanceId: 'td1', moduleId: 'tape_delay' },
      { instanceId: 'out1', moduleId: 'audio_out' },
    ],
    cables: [{ id: 'c1', from: { instance: 'td1', port: 'out_l' }, to: { instance: 'out1', port: 'in_l' } }],
  });
  const pd = exportPatchText({ patch, catalog, format: 'pd' });
  assert.match(pd.text, /#X obj \d+ \d+ delwrite~;/);
  const back = importPdToAbdmod(pd.text, catalog);
  assert.deepEqual(moduleIds(back.patch), ['tape_delay', 'audio_out']);
  assert.deepEqual(back.patch.cables.map((c) => `${c.from.port}>${c.to.port}`), ['out_l>in_l']);
  assert.deepEqual(back.unsupportedObjects, []);
});
