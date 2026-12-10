// Avisos del gestor de bancos y del importador Ksoloti/Pd: salen por el i18n de la WebUI,
// con las claves presentes en es y en y el texto en el idioma activo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bankNotice } from '../WebUI/src/ui/bankModalHelpers.mjs';
import { formatImportError } from '../WebUI/src/ui/axpImportSummary.mjs';
import { getDictionary, getLocale, setLocale } from '../WebUI/src/i18n/abdmI18n.mjs';
import { es } from '../WebUI/src/i18n/locales/es.mjs';
import { en } from '../WebUI/src/i18n/locales/en.mjs';

const withLocale = async (locale, fn) => {
  const prev = getLocale();
  setLocale(locale);
  try { return await fn(); } finally { setLocale(prev); }
};

const BANK_KINDS = ['error', 'unnamed', 'loadedMemory', 'loaded', 'merged', 'saved'];
const flattenKeys = (obj, prefix = '') => Object.entries(obj).flatMap(([k, v]) => (
  v && typeof v === 'object' && !Array.isArray(v) ? flattenKeys(v, `${prefix}${k}.`) : [`${prefix}${k}`]
));
const pick = (dict, path) => path.split('.').reduce((node, key) => node?.[key], dict);
const IMPORT_KEYS = ['error', 'cancel', 'confirm', 'silenced'];

test('las claves de banco e importador existen en es y en', async () => {
  for (const locale of ['es', 'en']) {
    await withLocale(locale, () => {
      const dict = getDictionary();
      for (const key of BANK_KINDS) {
        assert.ok(String(dict.bank?.[key] ?? '').length > 0, `${locale}: falta bank.${key}`);
      }
      for (const key of IMPORT_KEYS) {
        assert.ok(String(dict.importModal?.[key] ?? '').length > 0, `${locale}: falta importModal.${key}`);
      }
      for (const key of ['snapshotCablesDropped', 'syncCableDropped']) {
        assert.ok(String(dict.notice?.[key] ?? '').length > 0, `${locale}: falta notice.${key}`);
      }
      assert.match(dict.bank.loadedMemory, /\{name\}/);
      assert.match(dict.bank.merged, /\{n\}/);
      assert.match(dict.bank.error, /\{reason\}/);
      assert.match(dict.importModal.error, /\{ext\}/);
    });
  }
});

test('es y en declaran las mismas claves, y las de las dos modales estan traducidas', () => {
  const keysEs = flattenKeys(es).sort();
  const keysEn = flattenKeys(en).sort();
  assert.deepEqual(keysEn, keysEs, 'los diccionarios deben tener paridad exacta de claves');
  for (const path of ['bank.title', 'bank.saveDefault', 'bank.presetName', 'importModal.axpTitle', 'importModal.summaryOk', 'importModal.warnings']) {
    assert.ok(keysEs.includes(path), `falta la clave ${path}`);
  }
  for (const path of ['bank.namePlaceholder', 'bank.saveDefault', 'bank.formCancel', 'bank.empty', 'importModal.axpTitle', 'importModal.summaryOk', 'importModal.compatible']) {
    assert.notEqual(pick(es, path), pick(en, path), `${path} sigue en castellano dentro de en`);
  }
});

test('los avisos de banco salen en castellano, incluido el banco sin nombre', async () => {
  await withLocale('es', () => {
    assert.equal(bankNotice('error', { reason: 'JSON roto' }), 'Error banco: JSON roto');
    assert.equal(bankNotice('loadedMemory', { name: 'Factory Essentials' }), 'Banco cargado en memoria, sin guardar: Factory Essentials');
    assert.equal(bankNotice('loaded', { name: 'Factory Essentials' }), 'Banco cargado: Factory Essentials');
    assert.equal(bankNotice('merged', { n: 3 }), 'Fusionados 3 presets');
    assert.equal(bankNotice('saved', { name: 'User Bank' }), 'Banco guardado: User Bank');
    assert.equal(bankNotice('loaded', {}), 'Banco cargado: sin nombre');
  });
});

test('los mismos avisos de banco salen en ingles', async () => {
  await withLocale('en', () => {
    assert.equal(bankNotice('error', { reason: 'broken JSON' }), 'Bank error: broken JSON');
    assert.equal(bankNotice('loadedMemory', { name: 'Factory Essentials' }), 'Bank loaded in memory, not saved: Factory Essentials');
    assert.equal(bankNotice('loaded', { name: 'Factory Essentials' }), 'Bank loaded: Factory Essentials');
    assert.equal(bankNotice('merged', { n: 3 }), 'Merged 3 presets');
    assert.equal(bankNotice('saved', { name: 'User Bank' }), 'Bank saved: User Bank');
    assert.equal(bankNotice('loaded', {}), 'Bank loaded: unnamed');
  });
});

test('el error de importacion usa la extension y el idioma activo', async () => {
  await withLocale('es', () => {
    assert.equal(formatImportError('pd', 'XML roto'), 'Error .pd: XML roto');
    assert.equal(formatImportError('axp', 'sin catalogo'), 'Error .axp: sin catalogo');
    assert.equal(formatImportError(undefined, 'sin catalogo'), 'Error .axp: sin catalogo');
  });
  await withLocale('en', () => {
    assert.equal(formatImportError('pd', 'broken XML'), 'Error .pd: broken XML');
    assert.equal(formatImportError(undefined, 'no catalog'), 'Error .axp: no catalog');
  });
});
