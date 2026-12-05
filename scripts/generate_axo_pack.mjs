// Escribe el pack .axo de Ksoloti y abdCustomPack.gen.mjs desde specs/modules.
// Uso: node scripts/generate_axo_pack.mjs [--check]
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, loadSpecs } from './generate_registry.mjs';
import { PACK_MODULES } from './lib/axoPackBodies.mjs';
import { buildPackFiles } from './lib/axoPackFiles.mjs';

const ROOT = REPO_ROOT;
const sourceDirs = {
  prim: path.resolve(ROOT, '..', 'ABDShared', 'Code', 'DspPrimitives'),
  code: path.resolve(ROOT, '..', 'ABDShared', 'Code'),
};
const checkMode = process.argv.includes('--check');
const posix = (file) => file.split(path.sep).join('/');

let files;
try {
  const specs = new Map(loadSpecs(ROOT).map((spec) => [spec.id, spec]));
  files = buildPackFiles({ specs, sourceDirs });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

let changed = 0;
let stale = 0;
for (const { file, content } of files) {
  const target = path.join(ROOT, file);
  const prev = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
  if (prev === content) continue;
  if (checkMode) {
    console.error(`Desactualizado: ${posix(file)}`);
    stale += 1;
    continue;
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, 'utf8');
  changed += 1;
}

const total = Object.keys(PACK_MODULES).length;
if (stale > 0) {
  console.error(`axo pack desactualizado (${stale} de ${total + 1} ficheros); ejecuta node scripts/generate_axo_pack.mjs`);
  process.exitCode = 1;
} else {
  console.log(checkMode ? `axo pack al dia (${total} modulos)` : `axo pack generado (${total} modulos, ${changed} ficheros actualizados)`);
}
