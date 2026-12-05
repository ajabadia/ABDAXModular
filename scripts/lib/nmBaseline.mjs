// Baseline del dry-run: fija importados, cables conservados/perdidos, invalidos y el desglose por
// typeId para que el auditor avise (--check) cuando una tabla o un parser mueven las cifras.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const SCALARS = ['imported', 'cables', 'omitted', 'cablesToUnsupported', 'invalid'];

/** Huella del desglose por typeId: sha256 de "id:cables:parches" ordenado por id. */
export const typeIdDigest = (lostByTypeId) => createHash('sha256')
  .update(Object.entries(lostByTypeId).sort((a, b) => Number(a[0]) - Number(b[0])).map(([id, row]) => `${id}:${row.cables}:${row.patches}`).join('\n'))
  .digest('hex');

export function baselineOf(dryRun) {
  const lostByTypeId = Object.fromEntries([...dryRun.lostByTypeId]
    .sort((a, b) => a.typeId - b.typeId)
    .map((row) => [row.typeId, { cables: row.cables, patches: row.patches }]));
  return Object.fromEntries([...SCALARS.map((key) => [key, dryRun[key]]), ['typeIdDigest', typeIdDigest(lostByTypeId)], ['lostByTypeId', lostByTypeId]]);
}

export function diffBaseline(actual, expected) {
  const changes = SCALARS.filter((key) => actual[key] !== expected[key])
    .map((key) => `${key}: ${expected[key]} -> ${actual[key]}`);
  const ids = [...new Set([...Object.keys(actual.lostByTypeId ?? {}), ...Object.keys(expected.lostByTypeId ?? {})])]
    .map(Number).sort((a, b) => a - b);
  let named = 0;
  for (const id of ids) {
    const now = actual.lostByTypeId?.[id] ?? { cables: 0, patches: 0 };
    const was = expected.lostByTypeId?.[id] ?? { cables: 0, patches: 0 };
    if (now.cables !== was.cables || now.patches !== was.patches) {
      changes.push(`typeId ${id}: ${was.cables} cables / ${was.patches} parches -> ${now.cables} / ${now.patches}`);
      named += 1;
    }
  }
  // Respaldo por si el baseline se recorta y el desglose deja de poder compararse fila a fila.
  if (named === 0 && actual.typeIdDigest !== expected.typeIdDigest) {
    changes.push(`desglose por typeId: ${expected.typeIdDigest ?? '(sin hash)'} -> ${actual.typeIdDigest}`);
  }
  return changes;
}

export const readBaseline = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

export function writeBaseline(file, dryRun) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(baselineOf(dryRun), null, 2)}\n`, 'utf8');
}
