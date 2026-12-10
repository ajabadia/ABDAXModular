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
  // .axp/.pch no devuelven `dropped`: sin causa que contar no se pinta la linea de perdidas.
  assert.equal(view.droppedCount, 0);
  assert.equal(view.droppedText, '');
});

test('buildImportSummary incluye omitidos sin equivalencia y advertencias', () => {
  const res = {
    mappedCount: 1,
    patch: { rack: { modules: [{ moduleId: 'lfo' }], cables: [] } },
    unsupportedObjects: [{ type: 'obj-1' }, { type: 'obj-2' }],
    warnings: ['sin equivalente Axoloti: obj-1', 'puerto perdido: in2'],
    dropped: { unmapped: 2, port: 1, busTarget: 0, busSource: 0, controlBus: 0, dangling: 0 },
  };
  const view = buildImportSummary(res, 'pd');
  assert.equal(view.cableCount, 0);
  assert.equal(view.droppedCount, 3);
  assert.equal(view.droppedText, 'Conexiones descartadas (3): sin modulo equivalente (2), puerto inexistente (1)');
  assert.equal(view.unsupportedText, 'Omitidos sin equivalencia (2): obj-1, obj-2');
  assert.equal(view.warningsText, 'Advertencias (2): sin equivalente Axoloti: obj-1 | puerto perdido: in2');
});

test('buildImportSummary declara los objetos silenciados que no llegan a omitidos', () => {
  const res = {
    mappedCount: 1,
    patch: { rack: { modules: [{ moduleId: 'vco' }], cables: [] } },
    ignoredObjects: [{ type: 't', kind: 'message' }],
    ignoredByKind: { message: 2, gui: 1, directive: 0 },
    ignoredCount: 3,
    unsupportedObjects: [],
  };
  const view = buildImportSummary(res, 'pd');
  assert.equal(view.ignoredCount, 3);
  assert.equal(view.ignoredText, 'Silenciados sin modulo (3): 2 de mensaje/datos, 1 de GUI, 0 de directivas.');
  assert.equal(view.unsupportedText, '', 'silenciar no es omitir: no se mezclan');
});

test('buildImportSummary muestra los avisos agrupados por tipo con recuento', () => {
  const res = {
    mappedCount: 2,
    patch: { rack: { modules: [{ moduleId: 'vco' }], cables: [] } },
    unsupportedObjects: [{ type: 'snake~' }, { type: 'snake~' }, { type: 'cpole~' }],
    unsupportedByType: [{ type: 'snake~', count: 2 }, { type: 'cpole~', count: 1 }],
    warnings: ['objeto Pd no soportado: snake~', 'objeto Pd no soportado: snake~', 'objeto Pd no soportado: cpole~'],
    warningGroups: [
      { message: 'objeto Pd no soportado: snake~', count: 2 },
      { message: 'objeto Pd no soportado: cpole~', count: 1 },
    ],
  };
  const view = buildImportSummary(res, 'pd');
  assert.equal(view.unsupportedText, 'Omitidos sin equivalencia (3): snake~ (2), cpole~');
  assert.equal(view.warningsText, 'Advertencias (3): objeto Pd no soportado: snake~ (2) | objeto Pd no soportado: cpole~');
});

test('buildImportSummary agrupa los repetidos aunque el importador no los agrupe', () => {
  const res = {
    mappedCount: 1,
    patch: { rack: { modules: [{ moduleId: 'vco' }], cables: [] } },
    unsupportedObjects: [{ type: 'obj-1' }, { type: 'obj-1' }],
    warnings: ['sin equivalente: obj-1', 'sin equivalente: obj-1', 'puerto perdido: in2'],
  };
  const view = buildImportSummary(res, 'axp');
  assert.equal(view.unsupportedText, 'Omitidos sin equivalencia (2): obj-1 (2)');
  assert.equal(view.warningsText, 'Advertencias (3): sin equivalente: obj-1 (2) | puerto perdido: in2');
});

test('buildImportSummary lista todos los tipos agrupados, sin recortar', () => {
  const warnings = [];
  for (let i = 0; i < 9; i += 1) warnings.push(`aviso tipo ${i}`, `aviso tipo ${i}`);
  const res = { mappedCount: 1, patch: { rack: { modules: [{ moduleId: 'vco' }], cables: [] } }, warnings };
  const view = buildImportSummary(res, 'pd');
  assert.equal(view.warningsText,
    'Advertencias (18): aviso tipo 0 (2) | aviso tipo 1 (2) | aviso tipo 2 (2) | aviso tipo 3 (2) | aviso tipo 4 (2) | aviso tipo 5 (2) | aviso tipo 6 (2) | aviso tipo 7 (2) | aviso tipo 8 (2)');
  assert.equal('warningsDetailText' in view, false, 'el bloque con scroll ya ensena todos los tipos');
});

test('buildImportSummary tolera resultados incompletos y formatos desconocidos', () => {
  const view = buildImportSummary(undefined);
  assert.equal(view.ignoredText, '');
  assert.equal(view.ignoredCount, 0);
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

test('buildImportSummary informa los pines sin ruta de audio sin contarlos como aviso', () => {
  const view = buildImportSummary({
    mappedCount: 2,
    patch: { rack: { modules: [{ moduleId: 'step_seq_16' }, { moduleId: 'vco' }] }, cables: [] },
    infoPinLabels: ['sync', 'sync', 'link'],
  }, 'pch');
  assert.equal(view.infoCount, 3);
  assert.equal(view.infoText, 'Pines sin ruta de audio (3): sync (2), link');
  assert.equal(view.warningsText, '');
  assert.equal(buildImportSummary({ mappedCount: 1 }, 'pch').infoText, '');
});
