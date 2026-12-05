// El ranking de desbloqueo no ordena por frecuencia: elige en cada paso el bloque que mas patches
// nuevos cierra. Un bloque sin ningun patch a un bloque puede entrar antes que otro mas frecuente.
import test from 'node:test';
import assert from 'node:assert/strict';
import { unlockRanking } from './lib/nmUnlock.mjs';

const mk = (ids, ready = false) => ({ missingTypeIds: ids, ready100: ready });

test('el conjunto greedy elige el bloque que mas cierra, no el mas frecuente', () => {
  const patches = [
    ...Array.from({ length: 3 }, () => mk([1])),
    ...Array.from({ length: 2 }, () => mk([2])),
    ...Array.from({ length: 5 }, () => mk([1, 4])),
  ];
  const r = unlockRanking(patches, { top: 2 });
  assert.deepEqual(r.ranking.map((row) => [row.typeId, row.patches]), [[1, 3], [2, 2]], 'por si solos manda el 1');
  assert.deepEqual(r.plan.map((step) => [step.typeId, step.added]), [[1, 3], [4, 5]]);
  assert.deepEqual([r.planGain, r.planReady, r.ready], [8, 8, 0]);
});

test('el greedy no repite bloques y para cuando ya no cierra nada', () => {
  const r = unlockRanking([mk([3]), mk([3])], { top: 4 });
  assert.deepEqual(r.plan.map((step) => step.typeId), [3]);
  assert.equal(r.planGain, 2);
  assert.deepEqual(unlockRanking([], { top: 3 }).plan, []);
});
