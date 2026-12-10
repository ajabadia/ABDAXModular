// Dry-run de importacion de los patches que el auditor da por 100 % soportados: los convierte en
// memoria con importPchToAbdmod y cuenta modulos y cables que se pierden. No escribe nada: ni
// .abdmod, ni fixtures, ni logs; el llamador decide donde publicar el resumen.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importPchToAbdmod } from '../../WebUI/src/io/pchImporter.mjs';
import { parseAndValidateAbdmod } from '../../WebUI/src/io/patchSerializer.mjs';

const top = (map) => [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5);

const SPECS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'specs', 'modules');

/** Resume la importacion real de todos los parches con modulos (listos y parciales); `failures` guarda hasta 5 rutas que no convierten. */
export function importDryRun({ dir, patches = [], specsDir = SPECS_DIR } = {}) {
  const catalog = new Map();
  for (const file of fs.readdirSync(specsDir)) {
    if (!file.endsWith('.module.json')) continue;
    const spec = JSON.parse(fs.readFileSync(path.join(specsDir, file), 'utf8'));
    catalog.set(spec.id, spec);
  }
  const targets = patches.filter((entry) => entry.modules > 0);
  const ready = targets.filter((entry) => entry.ready100).length;
  let imported = 0;
  let failed = 0;
  let clean = 0;
  let cables = 0;
  let omitted = 0;
  let cablesToUnsupported = 0;
  let invalid = 0;
  const invalidExamples = [];
  const invalidErrors = new Map();
  const lostByTypeId = new Map();
  const failures = [];
  for (const entry of targets) {
    let result;
    try {
      const text = fs.readFileSync(path.join(dir, entry.path), 'utf8');
      result = importPchToAbdmod(text, catalog, { name: path.basename(entry.path) });
    } catch (error) {
      failed += 1;
      if (failures.length < 5) failures.push(entry.path);
      continue;
    }
    imported += 1;
    // La perdida se anota en el propio parche: el indice la publica por entrada y
    // build_nm_bank --clean-only puede filtrar sin volver a convertir el .pch.
    // Los pines sin ruta de audio (sync/link/gclk, spectral shape mod) se informan, no se pierden.
    const lostCables = result.lostCables ?? result.omittedCables;
    entry.cablesLost = lostCables;
    entry.cablesToUnsupported = result.cablesToUnsupported ?? 0;
    // El serializador no valida: se relee el .abdmod y se cuenta aparte el que no pasa.
    const check = parseAndValidateAbdmod(result.patch, catalog);
    if (!check.ok) {
      invalid += 1;
      if (invalidExamples.length < 5) invalidExamples.push({ path: entry.path, errors: check.errors ?? [] });
      for (const message of check.errors ?? []) invalidErrors.set(message, (invalidErrors.get(message) ?? 0) + 1);
    }
    cables += result.cableCount;
    omitted += lostCables;
    cablesToUnsupported += result.cablesToUnsupported ?? 0;
    for (const [typeId, count] of Object.entries(result.lostCablesByTypeId ?? {})) {
      const key = Number(typeId);
      const hit = lostByTypeId.get(key) ?? { typeId: key, cables: 0, patches: 0 };
      hit.cables += count;
      hit.patches += 1;
      lostByTypeId.set(key, hit);
    }
    if (lostCables === 0 && (result.cablesToUnsupported ?? 0) === 0) clean += 1;
  }
  const lost = omitted + cablesToUnsupported;
  const all = cables + lost;
  return {
    attempted: targets.length,
    ready,
    partial: targets.length - ready,
    imported,
    failed,
    invalid,
    invalidExamples,
    errorTop: top(invalidErrors),
    failures,
    clean,
    withLosses: imported - clean,
    cables,
    omitted,
    cablesToUnsupported,
    lostByTypeId: [...lostByTypeId.values()].sort((a, b) => b.cables - a.cables || a.typeId - b.typeId),
    lost,
    all,
    totalLossPct: all === 0 ? 0 : Number(((lost / all) * 100).toFixed(2)),
  };
}
