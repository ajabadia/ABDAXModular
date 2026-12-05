// Algunos exportadores guardan los .pch con CR suelto como separador ("\r\r"): sin normalizarlo,
// todo el fichero es una sola linea, no aparece [ModuleDump] y el importador responde "sin modulos".
// El auditor encontro 13 patches unicos del archivo con ese formato.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePchText, importPchToAbdmod } from '../WebUI/src/io/pchImporter.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPECS_DIR = path.join(ROOT, 'specs', 'modules');
const FIXTURE = path.join(ROOT, 'scripts', 'fixtures', 'pch', 'cr_only.pch');

const loadCatalog = () => {
  const map = new Map();
  for (const file of fs.readdirSync(SPECS_DIR)) {
    if (!file.endsWith('.module.json')) continue;
    const spec = JSON.parse(fs.readFileSync(path.join(SPECS_DIR, file), 'utf8'));
    map.set(spec.id, spec);
  }
  return map;
};

// Keyboard (#63) -> OscA (#7): dos modulos del catalogo y un cable valido.
const PATCH = [
  '[Header]',
  'Version=Nord Modular patch 3.0',
  '[/Header]',
  '[ModuleDump]',
  '1',
  '1 63 0 0',
  '2 7 5 5',
  '[/ModuleDump]',
  '[CableDump]',
  '1',
  '0 1 1 1 2 1 0',
  '[/CableDump]',
  '',
].join('\n');

test('un .pch con CR suelto (\\r\\r) parsea los modulos y los cables igual que en LF', () => {
  const lf = parsePchText(PATCH);
  const cr = parsePchText(PATCH.replace(/\n/g, '\r\r'));
  assert.deepEqual(cr.modules, lf.modules);
  assert.deepEqual(cr.cables, lf.cables);
  assert.equal(cr.version, 'Nord Modular patch 3.0');
});

test('el .pch de prueba con CR suelto importa modulos, cables y parametros desde disco', () => {
  const raw = fs.readFileSync(FIXTURE, 'utf8');
  assert.equal(raw.includes('\r\n'), false, 'el fixture no debe tener CRLF');
  assert.ok(raw.includes('\r\r'), 'el fixture debe separar las lineas con CR suelto');
  const result = importPchToAbdmod(raw, loadCatalog(), { name: 'cr_only' });
  const patch = typeof result.patch === 'string' ? JSON.parse(result.patch) : result.patch;
  const modules = patch.rack?.modules ?? patch.modules ?? [];
  assert.deepEqual(modules.map((mod) => mod.moduleId).sort(), ['midi_cv', 'vco']);
  assert.equal(result.cableCount, 1);
  assert.equal(modules.find((mod) => mod.moduleId === 'vco').params.coarse, 0);
});
