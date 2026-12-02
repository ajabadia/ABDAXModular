import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'WebUI', 'src', 'i18n', 'locales');
const enRaw = fs.readFileSync(path.join(dir, 'en.mjs'), 'utf8');
const esRaw = fs.readFileSync(path.join(dir, 'es.mjs'), 'utf8');

function collectKeys(obj, prefix = '') {
  const keys = [];
  for (const key of Object.keys(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (typeof obj[key] === 'object' && obj[key] !== null && !Array.isArray(obj[key])) {
      keys.push(...collectKeys(obj[key], full));
    } else {
      keys.push(full);
    }
  }
  return keys;
}

function parseLocale(text) {
  const match = text.match(/export const (en|es) = \{([\s\S]*)\};/);
  assert.ok(match, 'no se encontro la exportacion del locale');
  const body = match[2];
  const wrap = new Function('return {' + body + '}');
  return wrap();
}

const en = parseLocale(enRaw);
const es = parseLocale(esRaw);

const enKeys = new Set(collectKeys(en));
const esKeys = new Set(collectKeys(es));

test('paridad 1:1 entre en.mjs y es.mjs', () => {
  assert.deepEqual([...enKeys].sort(), [...esKeys].sort(), 'las claves EN y ES deben coincidir exactamente');
});

test('ningun valor de cadena vacio en en.mjs ni es.mjs', () => {
  function checkEmpty(obj, prefix = '') {
    const empty = [];
    for (const key of Object.keys(obj)) {
      const full = prefix ? `${prefix}.${key}` : key;
      const value = obj[key];
      if (typeof value === 'string' && value.trim().length === 0) empty.push(full);
      else if (typeof value === 'object' && value !== null && !Array.isArray(value)) empty.push(...checkEmpty(value, full));
    }
    return empty;
  }
  const enEmpty = checkEmpty(en);
  const esEmpty = checkEmpty(es);
  assert.deepEqual(enEmpty, [], `en.mjs tiene valores vacios: ${enEmpty.join(', ')}`);
  assert.deepEqual(esEmpty, [], `es.mjs tiene valores vacios: ${esEmpty.join(', ')}`);
});

test('en.mjs y es.mjs cumplen < 200 lineas, LF sin BOM y 0 emojis', async () => {
  for (const [label, text] of [['en.mjs', enRaw], ['es.mjs', esRaw]]) {
    assert.equal(text[0] === 0xef, false, `${label}: BOM detectado`);
    assert.equal(text.includes('\r'), false, `${label}: CRLF detectado`);
    const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
    assert.ok(lines < 200, `${label}: ${lines} lineas`);
    assert.ok(!/[\u{1F000}-\u{1FAFF}]/u.test(text), `${label}: emoji detectado`);
  }
});
