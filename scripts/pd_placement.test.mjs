import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';

const loadCatalog = () => {
  const map = new Map();
  for (const f of fs.readdirSync(path.resolve('specs/modules')).filter((x) => x.endsWith('.module.json'))) {
    const spec = JSON.parse(fs.readFileSync(path.resolve('specs/modules', f), 'utf8'));
    map.set(spec.id, spec);
  }
  return map;
};
const catalog = loadCatalog();

test('los modulos aplanados no comparten ancla en el rack', () => {
  const pd = [
    '#N canvas 0 0 600 400 12;',
    '#N canvas 10 10 300 200 sub 0;',
    '#X obj 20 20 *~ 0.5;',
    '#X obj 20 20 dac~;',
    '#X restore 10 10 pd sub;',
  ].join('\n');
  const res = importPdToAbdmod(pd, catalog);
  const anchors = res.patch.rack.modules.map((m) => `${m.row}:${m.hpPos}`);
  assert.deepEqual(res.patch.rack.modules.map((m) => m.moduleId), ['vca', 'audio_out']);
  assert.equal(new Set(anchors).size, anchors.length, 'los dos modulos deben ocupar anclas distintas');
  assert.deepEqual(res.patch.cables, []);
  assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true);
});
