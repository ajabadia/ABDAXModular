/**
 * Deduplica por CONTENIDO una carpeta de parches .pch dejando un solo fichero por parche.
 * Nombre canonico: el que coincide con el titulo del sitio; si no, el que no lleva sufijo
 * --id8 (colision de titulo); luego el mas legible (con espacios, sin guiones bajos).
 * Los perdedores se borran y quedan listados en nmeditor_dedupe_report.json.
 *
 * Uso:
 *   node scripts/dedupe_nm_library.mjs --library <carpeta> [--metadata <json>] [--apply]
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { normalizePch, sha256 } from './nm_archive_audit.mjs';

// Misma convencion de igualdad que nm_archive_audit.mjs / nm_archive_index.json.
export const digest = (text) => sha256(normalizePch(text));
export const cleanName = (title) => String(title || 'patch')
  .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
  .replace(/[. ]+$/, '')
  .slice(0, 120) || 'patch';

/** Titulos del sitio ya saneados; vacio si no hay metadatos. */
export function readSiteTitles(metadataPath) {
  const titles = new Set();
  if (!metadataPath || !fs.existsSync(metadataPath)) return titles;
  const meta = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
  for (const p of meta.patches || meta) if (p.title) titles.add(cleanName(p.title).toLowerCase());
  return titles;
}

/** Agrupa los .pch de una carpeta plana por contenido normalizado. */
export function groupFiles(dir) {
  const files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.pch'));
  const groups = new Map();
  for (const file of files) {
    const hash = digest(fs.readFileSync(path.join(dir, file), 'utf8'));
    if (!groups.has(hash)) groups.set(hash, []);
    groups.get(hash).push(file);
  }
  return { files, groups };
}

/** Menor es mejor: titulo oficial, sin sufijo --id8, con espacios, sin guiones bajos. */
export function rankFile(file, siteTitles) {
  const base = file.slice(0, -4);
  return [
    siteTitles.has(base.toLowerCase()) ? 0 : 1,
    /--[0-9a-f]{8}$/i.test(base) ? 1 : 0,
    -(base.match(/ /g) || []).length,
    (base.match(/_/g) || []).length,
    base.toLowerCase(),
  ];
}

const compare = (a, b) => {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return 0;
};

/** Plan sin efectos secundarios: que se queda y que se borraria en cada grupo. */
export function planDedupe({ dir, siteTitles = new Set() }) {
  const { files, groups } = groupFiles(dir);
  const removed = [...groups.values()]
    .filter((group) => group.length > 1)
    .map((group) => {
      const [keep, ...drop] = [...group].sort((a, b) => compare(rankFile(a, siteTitles), rankFile(b, siteTitles)));
      return { keep, deleted: drop };
    });
  return { files, unique: groups.size, removed };
}

export function applyDedupe({ dir, siteTitles = new Set(), now = new Date() }) {
  const plan = planDedupe({ dir, siteTitles });
  for (const item of plan.removed) for (const file of item.deleted) fs.unlinkSync(path.join(dir, file));
  const after = plan.files.length - plan.removed.reduce((n, item) => n + item.deleted.length, 0);
  fs.writeFileSync(path.join(dir, 'nmeditor_dedupe_report.json'), JSON.stringify({ generatedAt: new Date(now).toISOString(), before: plan.files.length, after, groups: plan.removed }, null, 1));
  return { ...plan, after };
}

export function run(argv = process.argv.slice(2)) {
  const arg = (name, fallback) => {
    const i = argv.indexOf('--' + name);
    return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
  };
  const apply = argv.includes('--apply');
  if (!arg('library')) {
    console.error('falta --library');
    return 2;
  }
  const dir = path.resolve(arg('library'));
  const metadataPath = arg('metadata', path.join(dir, 'nmeditor_patches_metadata.json'));
  const siteTitles = readSiteTitles(metadataPath);
  if (siteTitles.size === 0) console.warn('sin metadatos: ' + metadataPath + ' (se puntua solo por forma del nombre)');

  const result = apply ? applyDedupe({ dir, siteTitles }) : planDedupe({ dir, siteTitles });
  const total = result.removed.reduce((n, item) => n + item.deleted.length, 0);
  console.log(`ficheros: ${result.files.length}, contenidos distintos: ${result.unique}, grupos duplicados: ${result.removed.length}`);
  for (const item of result.removed) console.log(`  ${item.keep}  <-  ${item.deleted.join(', ')}`);
  console.log(`${apply ? 'borrados' : 'a borrar (dry-run)'}: ${total} ficheros, quedarian ${result.files.length - total}`);
  if (apply) {
    console.log('informe: ' + path.join(dir, 'nmeditor_dedupe_report.json'));
  }
  return 0;
}

const isMain = process.argv[1] !== undefined && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) process.exitCode = run();
