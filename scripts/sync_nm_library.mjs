/**
 * Sincroniza la libreria local con nordmodulareditor.com comparando CONTENIDO, no nombres.
 * Descarga cada parche G1 de los metadatos y solo lo guarda si no existe ya uno identico
 * (normalizando saltos de linea y espacios finales) en archive/ o en library/.
 *
 * Uso:
 *   node scripts/sync_nm_library.mjs --library <carpeta library> --archive <carpeta archive>
 *        [--metadata <json>] [--dry] [--limit N] [--concurrency 6]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const API = 'https://nordmodulareditor.com/api';
const UA = 'ABDModular-library-sync/1.0 (local use)';

export const normalize = (text) => text.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').trim();
export const digest = (text) => crypto.createHash('sha1').update(normalize(text)).digest('hex');
export const cleanName = (title) => String(title || 'patch')
  .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
  .replace(/[. ]+$/, '')
  .slice(0, 120) || 'patch';

/** Todos los .pch de una carpeta, recursivo. */
export const walk = (dir, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.toLowerCase().endsWith('.pch')) out.push(full);
  }
  return out;
};

export const getText = async (url, tries = 4) => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
      if (res.status === 429 || res.status >= 500) throw new Error('HTTP ' + res.status);
      if (!res.ok) return null;
      return (await res.json())?.patchFileText ?? null;
    } catch (err) {
      if (attempt >= tries) throw new Error(url + ': ' + err.message);
      await new Promise((r) => setTimeout(r, 500 * attempt));
    }
  }
};

/** Indice de contenido: nombre normalizado -> hashes, y hash -> fichero que lo tiene. */
export const indexDir = (files) => {
  const byName = new Map();
  const byHash = new Map();
  for (const full of files) {
    const hash = digest(fs.readFileSync(full, 'utf8'));
    const name = path.basename(full, path.extname(full)).toLowerCase();
    if (!byName.has(name)) byName.set(name, new Set());
    byName.get(name).add(hash);
    if (!byHash.has(hash)) byHash.set(hash, full);
  }
  return { byName, byHash, count: files.length };
};

/** Decide que hacer con un parche descargado, sin tocar el disco. */
export function classifyPatch({ text, id, title, archive, library, used }) {
  if (!text || !/\[ModuleDump\]/i.test(text)) return { kind: 'sin_moduledump' };
  const hash = digest(text);
  const base = cleanName(title);
  const key = base.toLowerCase();
  if (archive.byName.get(key)?.has(hash)) return { kind: 'ya_en_archive' };
  if (library.byName.get(key)?.has(hash)) return { kind: 'ya_en_library' };
  // Mismo contenido ya bajado con otro nombre (p. ej. sufijo --id8 por colision de titulo).
  if (library.byHash.has(hash)) return { kind: 'ya_en_library', file: path.basename(library.byHash.get(hash)) };
  if (archive.byHash.has(hash)) return { kind: 'mismo_contenido_otro_nombre', otro: archive.byHash.get(hash) };
  const taken = used.get(key);
  const conflict = Boolean(taken && taken !== hash);
  return { kind: 'nuevo', hash, key, conflict, file: conflict ? `${base}--${String(id).slice(0, 8)}.pch` : `${base}.pch` };
}

const STATS = {
  ya_en_archive: 'identicalArchive', ya_en_library: 'identicalLibrary',
  mismo_contenido_otro_nombre: 'sameContentOtherName', nuevo: 'downloaded', sin_moduledump: 'noModuleDump',
};

export async function run(argv = process.argv.slice(2), { fetchText = getText } = {}) {
  const arg = (name, fallback) => {
    const i = argv.indexOf('--' + name);
    return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
  };
  const dry = argv.includes('--dry');
  if (!arg('library') || !arg('archive')) {
    console.error('faltan --library y --archive');
    return 2;
  }
  const libraryDir = path.resolve(arg('library'));
  const archiveDir = path.resolve(arg('archive'));
  const metadataPath = arg('metadata', path.join(libraryDir, 'nmeditor_patches_metadata.json'));
  const limit = Number(arg('limit', '0')) || Infinity;
  const concurrency = Number(arg('concurrency', '6'));

  const meta = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
  const items = (meta.patches || meta).filter((p) => p.patchType === 'g1').slice(0, limit);
  console.log(`metadatos: ${items.length} parches G1 (${metadataPath})`);

  const archive = indexDir(walk(archiveDir));
  console.log(`archive: ${archive.count} .pch indexados (${archive.byHash.size} contenidos distintos)`);
  const libraryFiles = fs.existsSync(libraryDir)
    ? fs.readdirSync(libraryDir).filter((f) => f.toLowerCase().endsWith('.pch')).map((f) => path.join(libraryDir, f))
    : [];
  const library = indexDir(libraryFiles);
  console.log(`library: ${library.count} .pch indexados`);

  const stats = { identicalArchive: 0, identicalLibrary: 0, sameContentOtherName: 0, downloaded: 0, nameConflict: 0, failed: 0, noModuleDump: 0 };
  const used = new Map(libraryFiles.map((f) => [path.basename(f, path.extname(f)).toLowerCase(), digest(fs.readFileSync(f, 'utf8'))]));
  const report = [];

  const handle = async (item) => {
    const text = await fetchText(`${API}/patches/${item.id}`);
    const outcome = classifyPatch({ text, id: item.id, title: item.title, archive, library, used });
    stats[STATS[outcome.kind]] += 1;
    if (outcome.conflict) stats.nameConflict += 1;
    if (outcome.kind === 'nuevo') {
      if (!dry) {
        fs.writeFileSync(path.join(libraryDir, outcome.file), text);
        library.byHash.set(outcome.hash, outcome.file);
        if (!library.byName.has(outcome.key)) library.byName.set(outcome.key, new Set());
        library.byName.get(outcome.key).add(outcome.hash);
      }
      used.set(outcome.key, outcome.hash);
    }
    const row = { id: item.id, title: item.title, result: outcome.kind };
    if (outcome.file) row.file = outcome.file;
    if (outcome.otro) row.otro = path.relative(archiveDir, outcome.otro);
    report.push(row);
  };

  for (let i = 0; i < items.length; i += concurrency) {
    const batch = items.slice(i, i + concurrency);
    const results = await Promise.allSettled(batch.map(handle));
    for (const r of results) if (r.status === 'rejected') { stats.failed += 1; console.error('  fallo: ' + r.reason.message); }
    if (i % 600 === 0) console.log(`  ${i + batch.length}/${items.length} revisados...`);
  }

  console.log('=== resultado ===');
  console.log(`ya identicos en archive: ${stats.identicalArchive}`);
  console.log(`ya identicos en library: ${stats.identicalLibrary}`);
  console.log(`mismo contenido con otro nombre en archive: ${stats.sameContentOtherName}`);
  console.log(`nuevos descargados${dry ? ' (dry-run, no escritos)' : ''}: ${stats.downloaded} (colisiones de nombre: ${stats.nameConflict})`);
  console.log(`sin [ModuleDump]: ${stats.noModuleDump}, fallos: ${stats.failed}`);
  if (!dry) {
    const reportPath = path.join(libraryDir, 'nmeditor_sync_report.json');
    fs.writeFileSync(reportPath, JSON.stringify({ generatedAt: new Date().toISOString(), stats, patches: report }, null, 1));
    console.log('informe: ' + reportPath);
  }
  return 0;
}

const isMain = process.argv[1] !== undefined && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) run().then((code) => { process.exitCode = code; }, (err) => { console.error('ERROR ' + err.message); process.exitCode = 1; });
