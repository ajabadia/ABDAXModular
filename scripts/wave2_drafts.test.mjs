import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { validateModuleSpec } from './lib/validateModuleSpec.mjs';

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

const MANIFESTS = [
  'specs/wave2/noise_sh.module.json',
  'specs/wave2/attenuverter.module.json',
  'specs/wave2/slew_glide.module.json',
  'specs/wave2/quantizer.module.json',
  'specs/wave2/env_follower.module.json',
  'specs/wave2/midi_monitor.module.json',
];

MANIFESTS.forEach(path => {
  test(`${path}: cumple reglas de linea/BOM/lineas/emoji`, () => {
    bomCheck(path);
    lfCheck(path);
    lineLimit(path, 200);
    emojiCheck(path);
  });

  test(`${path}: valida contra el contrato del esquema`, () => {
    const errors = validateManifest(path);
    assert.ok(errors.length === 0, `Errores de validacion en ${path}: ${errors.join('; ')}`);
  });
});

test('validador exporta validateModuleSpec y eachItem', async () => {
  assert.strictEqual(typeof validateModuleSpec, 'function');
  const mod = await import('./lib/validateModuleSpec.mjs');
  assert.strictEqual(typeof mod.eachItem, 'function');
});
