// El baseline del dry-run avisa cuando las cifras se mueven: fija los escalares y el desglose por
// typeId, y nombra cada diferencia. No toca el archivo real para poder probarlo sin el archivo .pch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { baselineOf, diffBaseline, typeIdDigest } from './lib/nmBaseline.mjs';

const dry = {
  imported: 10, cables: 90, omitted: 10, cablesToUnsupported: 1, invalid: 0,
  lostByTypeId: [{ typeId: 7, cables: 6, patches: 3 }, { typeId: 2, cables: 4, patches: 2 }],
};

test('baselineOf fija las cifras y ordena el desglose por typeId', () => {
  const base = baselineOf(dry);
  assert.deepEqual(Object.keys(base), ['imported', 'cables', 'omitted', 'cablesToUnsupported', 'invalid', 'typeIdDigest', 'lostByTypeId']);
  assert.deepEqual(Object.keys(base.lostByTypeId), ['2', '7']);
  assert.deepEqual(base.lostByTypeId['7'], { cables: 6, patches: 3 });
  assert.match(base.typeIdDigest, /^[0-9a-f]{64}$/);
});

test('el hash del desglose cambia con cualquier cable o parche movido', () => {
  const map = { 2: { cables: 4, patches: 2 }, 7: { cables: 6, patches: 3 } };
  assert.equal(baselineOf(dry).typeIdDigest, typeIdDigest(map));
  assert.equal(typeIdDigest(map), typeIdDigest({ 7: map['7'], 2: map['2'] }), 'no depende del orden');
  assert.notEqual(typeIdDigest(map), typeIdDigest({ ...map, 7: { cables: 5, patches: 3 } }));
  assert.notEqual(typeIdDigest(map), typeIdDigest({ ...map, 2: { cables: 4, patches: 1 } }));
});

test('si el detalle y el hash no cuadran, el hash lo denuncia', () => {
  const base = baselineOf(dry);
  const changes = diffBaseline(base, { ...base, typeIdDigest: 'a'.repeat(64) });
  assert.equal(changes.length, 1);
  assert.match(changes[0], /^desglose por typeId: a{64} -> [0-9a-f]{64}$/);
});

test('diffBaseline calla si nada cambia y nombra cada cifra movida', () => {
  const base = baselineOf(dry);
  assert.deepEqual(diffBaseline(base, base), []);
  const moved = {
    ...base, imported: 9,
    lostByTypeId: { ...base.lostByTypeId, 7: { cables: 5, patches: 3 }, 99: { cables: 1, patches: 1 } },
  };
  const changes = diffBaseline(moved, base);
  assert.ok(changes.includes('imported: 10 -> 9'), changes.join('\n'));
  assert.ok(changes.some((line) => line.startsWith('typeId 7: 6 cables')), changes.join('\n'));
  assert.ok(changes.some((line) => line.startsWith('typeId 99: 0 cables')), changes.join('\n'));
});
