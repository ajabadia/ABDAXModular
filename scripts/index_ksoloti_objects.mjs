// Indexador XML de objetos Ksoloti/Axoloti (.axo).
// Modo de uso:
//   node scripts/index_ksoloti_objects.mjs
//   node scripts/index_ksoloti_objects.mjs --out specs/ksoloti/ksoloti_index.json
//   node scripts/index_ksoloti_objects.mjs --limit 50
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { exit } from 'node:process';
import { parseAxo } from './ksoloti_axo_parser.mjs';

export { parseAxo };

const DEFAULT_ROOT = 'C:/Users/ajaba/ksoloti/1.1.0';
const DEFAULT_FIXTURE_LIB = 'test-fixture-lib';
const AXO_EXT = '.axo';

const LIB_DIRS = [
  { key: 'axoloti-factory', relative: 'axoloti-factory/objects' },
  { key: 'ksoloti-objects', relative: 'ksoloti-objects/objects' },
  { key: 'axoloti-contrib', relative: 'axoloti-contrib/objects' },
  { key: 'ksoloti-contrib', relative: 'ksoloti-contrib/objects' },
];

function collectAxoFiles(rootDir, libKey) {
  const files = [];
  function walk(dir) {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const ent of entries) {
      const cur = join(dir, ent.name);
      if (ent.isDirectory()) walk(cur);
      else if (ent.isFile() && ent.name.toLowerCase().endsWith(AXO_EXT)) files.push({ path: cur, libKey });
    }
  }
  walk(rootDir);
  return files;
}

function indexFromRoot(root) {
  const catalog = [];
  for (const lib of LIB_DIRS) {
    const dir = join(root, lib.relative);
    const files = collectAxoFiles(dir, lib.key);
    console.error(`library ${lib.key}: ${files.length} archivos .axo encontrados`);
    let parsedCount = 0, goodRawCount = 0;
    for (const file of files) {
      let raw;
      try { raw = readFileSync(file.path, 'utf-8'); } catch { continue; }
      if (!raw || !raw.includes('<objdefs>')) continue;
      goodRawCount++;
      const parsed = parseAxo(raw, file.libKey);
      if (!parsed) continue;
      parsedCount++;
      for (const p of (Array.isArray(parsed) ? parsed : [parsed])) {
        p.sourcePath = file.path;
        catalog.push(p);
      }
    }
    console.error(`library ${lib.key}: ${goodRawCount} archivos con <objdefs> (raw)`);
    console.error(`library ${lib.key}: ${parsedCount} archivos con <objdefs> parseados`);
    if (lib.key === 'ksoloti-objects') {
      console.error(`  total objetos ksoloti: ${catalog.filter((x) => x.library === 'ksoloti-objects').length}`);
    }
  }
  return catalog;
}

function parseArgs() {
  const args = process.argv.slice(2);
  const out = { limit: Infinity, outPath: null, root: null, fixture: null };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--out' && i + 1 < args.length) out.outPath = args[++i];
    else if (a === '--limit' && i + 1 < args.length) { const v = Number(args[++i]); if (Number.isFinite(v) && v >= 1) out.limit = Math.floor(v); }
    else if (a === '--root' && i + 1 < args.length) out.root = args[++i];
    else if (a === '--fixture' && i + 1 < args.length) out.fixture = args[++i];
  }
  return out;
}

const opts = parseArgs();
const root = opts.root || DEFAULT_ROOT;
let catalog;

if (opts.fixture) {
  let raw;
  try { raw = readFileSync(opts.fixture, 'utf-8'); } catch { console.error(`No se pudo leer el fixture: ${opts.fixture}`); exit(1); }
  const parsed = parseAxo(raw, DEFAULT_FIXTURE_LIB);
  if (!parsed) { console.error('El fixture no contiene objetos parseables'); exit(1); }
  catalog = (Array.isArray(parsed) ? parsed : [parsed]).filter((p) => p.id && p.id.trim().length > 0);
} else {
  catalog = indexFromRoot(root);
}

const total = catalog.length;
const limited = catalog.slice(0, opts.limit);
const lineSep = String.fromCharCode(10);

if (opts.outPath) {
  writeFileSync(opts.outPath, JSON.stringify(limited, null, 2) + lineSep, 'utf-8');
  console.log(`escrito ${limited.length} de ${total} / ${opts.outPath}`);
} else {
  for (const item of limited) console.log(JSON.stringify(item));
  console.log(`${lineSep}# total ${total}, mostrados ${limited.length}`);
}
exit(0);
