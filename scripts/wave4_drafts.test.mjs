import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateModuleSpec } from './lib/validateModuleSpec.mjs';
import { strict as assert } from 'node:assert';
import { eachItem } from './lib/validateModuleSpec.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '..');
const wave4Dir = resolve(projectRoot, 'specs/wave4');

const files = readdirSync(wave4Dir)
  .filter(f => f.endsWith('.module.json'))
  .sort();

const LS = '\n'.charCodeAt(0);
const CR = '\r'.charCodeAt(0);

// ---------- reglas de fichero ----------

function bomCheck(path) {
  const buf = readFileSync(path);
  assert.ok(!buf.slice(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), `BOM detectado en ${path}`);
}

function lfCheck(path) {
  const text = readFileSync(path, 'utf-8');
  assert.ok(!text.includes(String.fromCharCode(CR)), `CR detectado en ${path}`);
}

function lineLimit(path, max) {
  const text = readFileSync(path, 'utf-8');
  const lines = text.split(String.fromCharCode(LS)).filter(l => l !== '');
  assert.ok(lines.length <= max, `${path}: ${lines.length} lineas, maximo ${max}`);
}

function emojiCheck(path) {
  const text = readFileSync(path, 'utf-8');
  assert.ok(!/[\u{1F000}-\u{1FFFF}]|[\u2600-\u27BF]|[\u{2700}-\u{27BF}]/u.test(text), `emoji detectado en ${path}`);
}

// ---------- validacion del contrato de manifiesto ----------

function validateManifest(path) {
  const raw = readFileSync(path, 'utf-8');
  const spec = JSON.parse(raw);
  const errors = [];
  validateModuleSpec(spec, (where, msg) => errors.push(`${where}: ${msg}`));
  return errors;
}

// ---------- tests ----------

files.forEach(path => {
  const abs = resolve(wave4Dir, path);

  test(`${path}: cumple reglas de linea/BOM/lineas/emoji`, () => {
    bomCheck(abs);
    lfCheck(abs);
    lineLimit(abs, 200);
    emojiCheck(abs);
  });

  test(`${path}: valida contra el contrato del esquema`, () => {
    const errors = validateManifest(abs);
    assert.ok(errors.length === 0, `Errores de validacion en ${path}: ${errors.join('; ')}`);
  });
});

test('validador exporta validateModuleSpec y eachItem', async () => {
  assert.strictEqual(typeof validateModuleSpec, 'function');
  assert.strictEqual(typeof eachItem, 'function');
});
