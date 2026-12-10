import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PD_ALIASES, importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { PD_MESSAGE, pdIgnoredKind } from '../WebUI/src/io/pdTables.mjs';

// `metro`, `random`, `readsf~` y `tabplay~` salieron de PD_MESSAGE: se resolvian como ruido de
// mensajes y ganaron modulo. Estos tests fijan a que spec llega cada uno para que un cambio en
// las tablas no los devuelva al silencio sin que nadie se entere.
const TYPES = ['metro', 'random', 'readsf~', 'tabplay~'];
const loadCatalog = (ids) => {
  const dir = path.resolve('specs/modules');
  const all = fs.readdirSync(dir).filter((f) => f.endsWith('.module.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  return new Map(all.filter((s) => !ids || ids.includes(s.id)).map((s) => [s.id, s]));
};
const box = (type) => `#N canvas 0 0 600 400 12;\n#X obj 20 20 ${type};\n`;
const resolveTo = (type, ids) => {
  const res = importPdToAbdmod(box(type), loadCatalog(ids));
  assert.equal(res.ignoredCount, 0, `${type} no debe silenciarse`);
  assert.deepEqual(res.ignoredObjects, [], `${type} no es ruido de mensajes`);
  assert.deepEqual(res.unsupportedObjects, [], `${type} no debe quedar sin mapear`);
  assert.deepEqual(res.warnings, [], `${type} no debe avisar`);
  assert.equal(res.mappedCount, 1);
  return res.patch.rack.modules.map((m) => m.moduleId);
};

test('metro y random resuelven a sus modulos de reloj y azar', () => {
  assert.deepEqual(resolveTo('metro'), ['clock_sync']);
  assert.deepEqual(resolveTo('random'), ['rand_cv']);
});

test('readsf~ y tabplay~ resuelven a sample_player', () => {
  assert.deepEqual(resolveTo('readsf~'), ['sample_player']);
  assert.deepEqual(resolveTo('tabplay~'), ['sample_player']);
});

test('readsf~ cae en la spec que lo declara si sample_player no esta en el catalogo', () => {
  assert.deepEqual(resolveTo('readsf~', ['user_sampler']), ['user_sampler']);
  assert.deepEqual(resolveTo('readsf~', ['sample_player']), ['sample_player']);
});

test('los cuatro entran juntos en un parche sin silenciarse', () => {
  const lines = TYPES.map((type, i) => `#X obj 20 ${20 + i * 30} ${type};`);
  const res = importPdToAbdmod(`#N canvas 0 0 600 400 12;\n${lines.join('\n')}\n`, loadCatalog());
  assert.equal(res.ignoredCount, 0);
  assert.deepEqual(res.patch.rack.modules.map((m) => m.moduleId),
    ['clock_sync', 'rand_cv', 'sample_player', 'sample_player']);
  assert.deepEqual(res.warnings, []);
});

test('el borrado de PD_MESSAGE sigue en pie y con la ruta de mapeo declarada', () => {
  for (const type of TYPES) {
    assert.equal(PD_MESSAGE.has(type), false, `${type} no vuelve a PD_MESSAGE`);
    assert.equal(pdIgnoredKind(type), null, `${type} no puede clasificarse como ruido`);
  }
  // metro/random/tabplay~ entran por alias; readsf~ solo por `export.puredata.object`.
  assert.equal(PD_ALIASES.metro, 'clock_sync');
  assert.equal(PD_ALIASES.random, 'rand_cv');
  assert.equal(PD_ALIASES['tabplay~'], 'sample_player');
  assert.equal(PD_ALIASES['readsf~'], undefined);
});
