// Los avisos del drop pasan por el i18n de la WebUI: mismo texto en el idioma activo
// y las tres claves presentes en todos los diccionarios (es/en).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRackDropHandler } from '../WebUI/src/preview/rackDropHandler.mjs';
import { getDictionary, getLocale, setLocale } from '../WebUI/src/i18n/abdmI18n.mjs';

const file = (name, text = '{}') => ({ name, text: async () => text });
const rackDict = (dict) => dict.rack ?? dict;

const noticesFor = async (files) => {
  const notice = [];
  const handler = createRackDropHandler({
    loadPatch: () => {}, getRackState: () => ({}), onNotice: (msg) => notice.push(msg),
  });
  await handler.handleFiles(files);
  return notice;
};

const withLocale = async (locale, fn) => {
  const prev = getLocale();
  setLocale(locale);
  try { await fn(); } finally { setLocale(prev); }
};

test('las claves del drop existen en el diccionario activo y llevan sus parametros', () => {
  const dict = rackDict(getDictionary());
  for (const key of ['dropUnsupported', 'dropBatchOne', 'dropBatchMany']) {
    assert.ok(String(dict[key] ?? '').length > 0, `falta rack.${key}`);
  }
  assert.match(dict.dropUnsupported, /\{file\}/);
  assert.match(dict.dropBatchOne, /\{file\}/);
  assert.match(dict.dropBatchMany, /\{n\}/);
  assert.match(dict.dropBatchMany, /\{file\}/);
});

test('con locale es los avisos salen en castellano, singular y plural', async () => {
  await withLocale('es', async () => {
    assert.deepEqual(await noticesFor([file('foto.png', 'binario')]), ['Formato no soportado: foto.png']);
    assert.deepEqual(await noticesFor([file('uno.abdmod'), file('dos.abdmod'), file('tres.pd')]), ['Solo se carga uno.abdmod: 2 ficheros mas ignorados']);
    assert.deepEqual(await noticesFor([file('uno.abdmod'), file('dos.abdmod')]), ['Solo se carga uno.abdmod: 1 fichero mas ignorado']);
  });
});

test('con locale en los mismos avisos salen en ingles, singular y plural', async () => {
  await withLocale('en', async () => {
    assert.deepEqual(await noticesFor([file('photo.png', 'binario')]), ['Unsupported format: photo.png']);
    assert.deepEqual(await noticesFor([file('one.abdmod'), file('two.abdmod'), file('three.pd')]), ['Only one.abdmod is loaded: 2 more files ignored']);
    assert.deepEqual(await noticesFor([file('one.abdmod'), file('two.abdmod')]), ['Only one.abdmod is loaded: 1 more file ignored']);
  });
});
