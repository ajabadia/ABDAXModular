// El top de bloques que faltan no se imprime vacio: con el catalogo completo se sustituye por una linea.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReport } from './lib/nmReport.mjs';

const summary = {
  files: 1, unique: 1, duplicates: 0, empty: 0, legacy: 0, blank: 0, withModules: 1,
  ready100: 1, readyPct: 100, partial: 0, modules: 2, mappedModules: 2, cables: 1,
  missingTypeIds: 0, missingUnmapped: 0, missingCatalog: 0, supportedTypeIds: 109,
};

test('sin typeId sin cubrir, el informe no imprime una tabla de bloques vacia', () => {
  const report = buildReport({ dir: 'archive', summary, rankedMissing: [], patches: [] }, { generatedAt: '2026-01-01' });
  assert.doesNotMatch(report, /## Top \d+ de bloques/);
  assert.doesNotMatch(report, /\| - \| - \| - \| - \| - \| - \| - \| - \|/);
  assert.match(report, /## Bloques G1 sin mapear/);
  assert.match(report, /No queda ningun bloque del G1 sin mapear: `NM_MODULES` cubre los 109 typeId/);
});

test('con typeId sin cubrir, el top sigue listando el bloque y su cobertura', () => {
  const rankedMissing = [{ typeId: 999, reason: 'unmapped', name: 'Rare & Odd', category: 'Legacy', patches: 1, occurrences: 1 }];
  const report = buildReport({
    dir: 'archive', summary: { ...summary, missingTypeIds: 1, missingUnmapped: 1 }, rankedMissing, patches: [],
  }, { generatedAt: '2026-01-01' });
  assert.match(report, /## Top 20 de bloques G1 que mas se repiten y faltan/);
  assert.match(report, /\| 1 \| 999 \| Rare & Odd \| Legacy \| sin mapear \| 1 \| 1 \| 100\.0 % \|/);
});
