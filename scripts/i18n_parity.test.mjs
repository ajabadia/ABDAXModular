// Paridad ES/EN del i18n de la WebUI: mismas claves recursivas, mismos parametros {x},
// higiene de los ficheros de WebUI/src/i18n y toda clave usada con t('...') declarada.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { en } from '../WebUI/src/i18n/locales/en.mjs';
import { es } from '../WebUI/src/i18n/locales/es.mjs';
import { LABELS as LABELS_EN } from '../WebUI/src/i18n/locales/labelsEn.mjs';
import { LABELS as LABELS_ES } from '../WebUI/src/i18n/locales/labelsEs.mjs';
import { choiceLabel, paramLabel, portLabel, setLocale } from '../WebUI/src/i18n/abdmI18n.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const i18nDir = path.join(root, 'WebUI', 'src', 'i18n');
const srcDir = path.join(root, 'WebUI', 'src');

const flatten = (obj, prefix = '', out = {}) => {
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) flatten(value, full, out);
    else out[full] = value;
  }
  return out;
};

const paramsOf = (value) => [...String(value).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

const walkMjs = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) return walkMjs(full);
  return entry.name.endsWith('.mjs') ? [full] : [];
});

const keysEs = flatten(es);
const keysEn = flatten(en);

test('es y en declaran exactamente las mismas claves recursivas', () => {
  assert.deepEqual(Object.keys(keysEn).sort(), Object.keys(keysEs).sort());
});

test('cada clave usa los mismos parametros {x} en es y en', () => {
  const mismatched = Object.keys(keysEs).filter((key) => (
    JSON.stringify(paramsOf(keysEs[key])) !== JSON.stringify(paramsOf(keysEn[key]))
  ));
  assert.deepEqual(mismatched, [], `placeholders distintos entre es y en: ${mismatched.join(', ')}`);
});

test('ningun fichero de i18n pasa de 199 lineas, con LF y sin BOM', () => {
  const files = walkMjs(i18nDir);
  assert.ok(files.length >= 4, 'deberia haber al menos abdmI18n.mjs y los cuatro ficheros de locale');
  for (const file of files) {
    const rel = path.relative(root, file);
    const buf = fs.readFileSync(file);
    assert.equal(buf[0] === 0xef && buf[1] === 0xbb, false, `${rel}: lleva BOM`);
    const text = buf.toString('utf8');
    assert.equal(text.includes('\r'), false, `${rel}: tiene CRLF`);
    const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
    assert.ok(lines < 200, `${rel}: ${lines} lineas`);
  }
});

test('labelsEs y labelsEn declaran las mismas etiquetas, una a una y sin repetir', () => {
  assert.deepEqual(Object.keys(LABELS_EN).sort(), Object.keys(LABELS_ES).sort());
  const keys = Object.keys(LABELS_ES);
  assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), [], 'claves repetidas en labelsEs');
});

test('labelsEs y labelsEn llevan los valores de choices, sin huecos ni claves repetidas', () => {
  const choiceKeys = ['lowpass', 'highpass', 'bandpass', 'notch', 'sine', 'saw', 'square', 'triangle',
    'pulse', 'off', 'on', 'step', 'fast', 'slow', 'linear', 'exponential', 'voice1', 'voice4'];
  const missing = choiceKeys.filter((k) => LABELS_ES[k] === undefined || LABELS_EN[k] === undefined);
  assert.deepEqual(missing, [], 'claves de choices ausentes en algun diccionario');
  const empty = Object.keys(LABELS_ES).filter((k) => !String(LABELS_ES[k]).trim() || !String(LABELS_EN[k]).trim());
  assert.deepEqual(empty, [], 'claves sin traduccion');
  assert.notDeepEqual(LABELS_ES.lowpass, LABELS_EN.lowpass, 'los choices se traducen de verdad');
});

test('paramLabel y portLabel traducen lo descriptivo y respetan las siglas Eurorack', () => {
  setLocale('es');
  assert.equal(paramLabel('Cutoff'), 'Corte');
  assert.equal(paramLabel('Attack'), 'Ataque');
  assert.equal(paramLabel('V/OCT'), 'V/OCT', 'las siglas quedan intactas');
  assert.equal(portLabel('OUT'), 'OUT');
  assert.equal(portLabel('Etiqueta libre'), 'Etiqueta libre', 'sin entrada cae a la original');
  setLocale('en');
  assert.equal(paramLabel('Cutoff'), 'Cutoff');
  assert.equal(paramLabel('Ataque'), 'Ataque', 'sin entrada inglesa cae a la original');
  assert.equal(portLabel('V/OCT'), 'V/OCT');
  setLocale('es');
});

test('los puertos compuestos traducen solo las palabras descriptivas', () => {
  setLocale('es');
  assert.equal(portLabel('CUTOFF CV'), 'Corte CV');
  assert.equal(portLabel('IN L'), 'IN L', 'siglas y canales intactos');
  assert.equal(portLabel('OUT R'), 'OUT R');
  assert.equal(portLabel('GATE'), 'GATE');
  setLocale('en');
  assert.equal(portLabel('Corte CV'), 'Corte CV', 'sin entrada inglesa cae a la original');
  assert.equal(portLabel('CUTOFF CV'), 'CUTOFF CV');
  setLocale('es');
});

test('choiceLabel traduce los valores de los displays y respeta siglas y numeros', () => {
  setLocale('es');
  assert.equal(choiceLabel('Lowpass'), 'Pasa bajo');
  assert.equal(choiceLabel('Saw'), 'Sierra');
  assert.equal(choiceLabel('Off'), 'Apagado');
  assert.equal(choiceLabel('LP24'), 'LP24', 'siglas del filtro intactas');
  assert.equal(choiceLabel('1/4'), '1/4', 'divisiones y valores intactos');
  assert.equal(choiceLabel('SynBass1'), 'SynBass1', 'nombres de preset intactos');
  setLocale('en');
  assert.equal(choiceLabel('Lowpass'), 'Lowpass');
  assert.equal(choiceLabel('Pasa bajo'), 'Pasa bajo', 'sin entrada inglesa cae a la original');
  setLocale('es');
});

test('toda clave usada con t(...) existe en el diccionario', () => {
  const declared = new Set(Object.keys(keysEs));
  const missing = [];
  for (const file of walkMjs(srcDir)) {
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(/\bt\('([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)'/g)) {
      if (!declared.has(match[1])) missing.push(`${path.relative(root, file)}: ${match[1]}`);
    }
  }
  assert.deepEqual([...new Set(missing)], [], 'claves t() sin traducir');
});
