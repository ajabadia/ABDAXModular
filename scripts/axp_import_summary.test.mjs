import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildImportSummary,
  detectImportFormat,
  formatImportError,
} from '../WebUI/src/ui/axpImportSummary.mjs';

test('detectImportFormat distingue .pd de .axp', () => {
  assert.equal(detectImportFormat('#N canvas 0 0 800 500 12;'), 'pd');
  assert.equal(detectImportFormat(''), 'pd');
  assert.equal(detectImportFormat(undefined), 'axp');
  assert.equal(detectImportFormat(null), 'axp');
});

test('detectImportFormat reconoce .pch por delante de .pd y .axp', () => {
  assert.equal(detectImportFormat(undefined, '[Header]\n[/Header]'), 'pch');
  assert.equal(detectImportFormat('#N canvas 0 0 800 500 12;', '[ModuleDump]'), 'pch');
  assert.equal(detectImportFormat('#N canvas 0 0 800 500 12;', undefined), 'pd');
});

test('buildImportSummary resume un .pch con modulos omitidos', () => {
  const res = {
    mappedCount: 2,
    patch: { rack: { modules: [{ moduleId: 'vco' }, { moduleId: 'vca' }] }, cables: [{}, {}] },
    unsupportedObjects: [{ type: 'Constant1 (#43)' }],
    warnings: ['Cable 1:0 -> 2:0 omitido: conector G1 sin equivalente'],
  };
  const view = buildImportSummary(res, 'pch');
  assert.equal(view.format, 'pch');
  assert.equal(view.ext, '.pch');
  assert.equal(view.badge, 'PCH');
  assert.equal(view.title, 'IMPORTAR NORD MODULAR (.pch)');
  assert.equal(view.canImport, true);
  assert.equal(view.cableCount, 2, 'los cables del .abdmod estan en la raiz del patch');
  assert.deepEqual(view.moduleIds, ['vco', 'vca']);
  assert.equal(view.unsupportedText, 'Omitidos sin equivalencia (1): Constant1 (#43)');
  assert.match(view.warningsText, /^Advertencias \(1\):/);
});

test('buildImportSummary sin modulos compatibles avisa y bloquea la importacion', () => {
  const view = buildImportSummary({ mappedCount: 0, patch: { rack: { modules: [], cables: [] } } }, 'pd');
  assert.equal(view.format, 'pd');
  assert.equal(view.ext, '.pd');
  assert.equal(view.badge, 'PD');
  assert.equal(view.title, 'IMPORTAR PURE DATA (.pd)');
  assert.equal(view.canImport, false);
  assert.equal(view.summaryText, 'No se ha encontrado ningun modulo compatible en este fichero .pd.');
  assert.equal(view.modulesText, '');
  assert.equal(view.unsupportedText, '');
  assert.equal(view.warningsText, '');
});

test('buildImportSummary resume modulos y cables del patch importado', () => {
  const res = {
    mappedCount: 3,
    patch: {
      rack: {
        modules: [{ moduleId: 'vco' }, { moduleId: 'vcf' }, { moduleId: 'vca' }],
        cables: [{}, {}, {}, {}],
      },
    },
  };
  const view = buildImportSummary(res, 'axp');
  assert.equal(view.canImport, true);
  assert.equal(view.mappedCount, 3);
  assert.equal(view.cableCount, 4);
  assert.deepEqual(view.moduleIds, ['vco', 'vcf', 'vca']);
  assert.equal(view.summaryText, 'Se importaran 3 modulos y 4 cables; se reemplazara el rack actual.');
  assert.equal(view.modulesText, 'Compatibles: vco, vcf, vca');
});

test('buildImportSummary incluye omitidos sin equivalencia y advertencias', () => {
  const res = {
    mappedCount: 1,
    patch: { rack: { modules: [{ moduleId: 'lfo' }], cables: [] } },
    unsupportedObjects: [{ type: 'obj-1' }, { type: 'obj-2' }],
    warnings: ['sin equivalente Axoloti: obj-1', 'puerto perdido: in2'],
  };
  const view = buildImportSummary(res, 'pd');
  assert.equal(view.cableCount, 0);
  assert.equal(view.unsupportedText, 'Omitidos sin equivalencia (2): obj-1, obj-2');
  assert.equal(view.warningsText, 'Advertencias (2): sin equivalente Axoloti: obj-1 | puerto perdido: in2');
});

test('buildImportSummary tolera resultados incompletos y formatos desconocidos', () => {
  const view = buildImportSummary(undefined);
  assert.equal(view.format, 'axp');
  assert.equal(view.canImport, false);
  assert.equal(view.summaryText, 'No se ha encontrado ningun modulo compatible en este fichero .axp.');

  const unknown = buildImportSummary({ mappedCount: 0 }, 'otro');
  assert.equal(unknown.title, 'IMPORTAR KSOLOTI (.axp)');
  assert.equal(unknown.ext, '.axp');
  assert.equal(unknown.badge, 'AXP');
});

test('formatImportError usa la extension del formato', () => {
  assert.equal(formatImportError('pd', 'XML roto'), 'Error .pd: XML roto');
  assert.equal(formatImportError('axp', 'XML roto'), 'Error .axp: XML roto');
  assert.equal(formatImportError(undefined, 'sin catalogo'), 'Error .axp: sin catalogo');
});
