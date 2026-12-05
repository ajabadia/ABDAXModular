/**
 * Descarga parches del Nord Modular desde nordmodulareditor.com (API publica, sin login).
 * Uso: node scripts/fetch_nm_patches.mjs [--synth g1|g2|all] [--out docs/temp/nm_patches] [--limit N]
 *      node scripts/fetch_nm_patches.mjs --from <lista.json> --out <carpeta>
 * Es resumible: salta los ficheros que ya existen y deja un manifest.json con los metadatos.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://nordmodulareditor.com/api';
const UA = 'ABDModular-patch-fetcher/1.0 (local use)';
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const synth = arg('synth', 'g1');
const outDir = path.resolve(root, arg('out', path.join('docs', 'temp', 'nm_patches')));
const limit = Number(arg('limit', '0')) || Infinity;
const concurrency = Number(arg('concurrency', '4'));
const pause = Number(arg('delay', '40'));
const fromJson = arg('from', '');
const manifestName = arg('manifest', 'manifest.json');

// Nombre legible al estilo de la libreria local: el titulo tal cual, sin caracteres prohibidos en Windows.
const titleName = (title) => String(title || 'patch')
  .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
  .replace(/[. ]+$/, '')
  .slice(0, 120) || 'patch';

const safeName = (title, id) => {
  const base = String(title || 'patch')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/[. ]+$/, '')
    .slice(0, 80) || 'patch';
  return `${base}--${id.slice(0, 8)}.pch`;
};

const getJson = async (url, tries = 4) => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
      if (res.status === 429 || res.status >= 500) throw new Error('HTTP ' + res.status);
      if (!res.ok) return null;
      return await res.json();
    } catch (err) {
      if (attempt >= tries) throw new Error(url + ': ' + err.message);
      await new Promise((r) => setTimeout(r, 500 * attempt));
    }
  }
};

const listing = async (page) => {
  const query = new URLSearchParams({ page: String(page), sort: 'date', direction: 'desc' });
  if (synth === 'g1' || synth === 'g2') query.set('synth', synth);
  const json = await getJson(`${API}/patches?${query}`);
  if (!json?.patches) throw new Error('respuesta de listado invalida en pagina ' + page);
  return json;
};

const main = async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const manifestPath = path.join(outDir, manifestName);
  const writeManifest = manifestName !== 'none';
  const manifest = writeManifest && fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : [];
  const known = new Map(manifest.map((m) => [m.id, m]));

  let items;
  if (fromJson) {
    const parsed = JSON.parse(fs.readFileSync(path.resolve(root, fromJson), 'utf8'));
    const list = Array.isArray(parsed) ? parsed : parsed.patches;
    if (!Array.isArray(list)) throw new Error('--from no contiene una lista de parches');
    items = list.slice(0, limit);
    console.log(`objetivo: ${items.length} parches de ${fromJson} -> ${outDir}`);
  } else {
    const first = await listing(1);
    const totalPages = Math.ceil(first.totalCount / (first.pageSize || 24));
    const target = Math.min(first.totalCount, limit);
    console.log(`objetivo: ${target} parches (synth=${synth}, ${totalPages} paginas) -> ${outDir}`);
    const queue = [];
    for (let page = 1; page <= totalPages; page += 1) {
      const json = page === 1 ? first : await listing(page);
      for (const item of json.patches) queue.push(item);
      if (queue.length >= target) break;
      await new Promise((r) => setTimeout(r, pause));
    }
    items = queue.slice(0, target);
  }

  const onDisk = new Set();
  for (const name of fs.readdirSync(outDir)) {
    if (name.toLowerCase().endsWith('.pch')) onDisk.add(name.toLowerCase());
  }
  const used = new Set();
  const baseName = (item) => (fromJson ? titleName(item.title) : safeName(item.title, item.id).replace(/\.pch$/, ''));
  const nameFor = (item) => {
    const base = baseName(item);
    let file = base + '.pch';
    if (used.has(file.toLowerCase())) file = `${base}--${item.id.slice(0, 8)}.pch`;
    used.add(file.toLowerCase());
    return file;
  };
  let saved = 0;
  let skipped = 0;
  let failed = 0;

  const fetchOne = async (item) => {
    // Con --from el nombre es el titulo (como en el archivo local): si ya hay un .pch con ese
    // nombre, ese parche ya estaba descargado.
    if (fromJson && onDisk.has((baseName(item) + '.pch').toLowerCase())) {
      skipped += 1;
      return;
    }
    const file = nameFor(item);
    const full = path.join(outDir, file);
    if (fs.existsSync(full)) {
      skipped += 1;
      if (!known.has(item.id)) known.set(item.id, { id: item.id, file, title: item.title });
      return;
    }
    const detail = await getJson(`${API}/patches/${item.id}`);
    const text = detail?.patchFileText;
    if (!text || !/\[ModuleDump\]/i.test(text)) {
      skipped += 1;
      known.set(item.id, { id: item.id, file: null, title: item.title, note: 'sin [ModuleDump]' });
      return;
    }
    fs.writeFileSync(full, text);
    saved += 1;
    known.set(item.id, {
      id: item.id,
      file,
      title: item.title,
      synth: item.patchType,
      tags: item.tags ?? '',
      likes: item.likeCount ?? 0,
      author: item.author?.nickname ?? item.creatorName ?? '',
      createdAt: item.createdAt ?? '',
      url: `https://nordmodulareditor.com/patches/${item.id}`,
    });
    if (saved % 50 === 0) console.log(`  ${saved} guardados... (ultimo: ${file})`);
  };

  for (let i = 0; i < items.length; i += concurrency) {
    const batch = items.slice(i, i + concurrency);
    const results = await Promise.allSettled(batch.map(fetchOne));
    for (const r of results) if (r.status === 'rejected') { failed += 1; console.error('  fallo: ' + r.reason.message); }
    if (i % 240 === 0 && writeManifest) fs.writeFileSync(manifestPath, JSON.stringify([...known.values()], null, 1));
    await new Promise((r) => setTimeout(r, pause));
  }

  if (writeManifest) fs.writeFileSync(manifestPath, JSON.stringify([...known.values()], null, 1));
  console.log(`listo: ${saved} nuevos, ${skipped} ya estaban/sin dump, ${failed} fallos.` + (writeManifest ? ` Manifest: ${manifestPath}` : ''));
};

main().catch((err) => {
  console.error('ERROR ' + err.message);
  process.exit(1);
});
