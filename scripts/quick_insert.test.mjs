// Insercion rapida en huecos: indice de insercion puro y su lectura desde el DOM del rack.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installSharedStubs } from './lib/testSharedStubs.mjs';

installSharedStubs();
const { insertIndexAt, resolveInsertIndex } = await import('../WebUI/src/preview/quickInsert.mjs');

const MODULES = [{ instanceId: 'vco_1' }, { instanceId: 'vcf_1' }, { instanceId: 'lfo_1' }];

// Dominio minimo: solo lo que consulta quickInsert (dataset, querySelectorAll y rects).
const chassis = (instanceId, left, width = 10) => ({
  dataset: { instanceId },
  getBoundingClientRect: () => ({ left, width }),
});
const row = (children = []) => ({ children, querySelectorAll: () => children });
const rowsWrapOf = (rows) => ({ querySelectorAll: () => rows });

test('resolveInsertIndex antepone el modulo cuando hay ids a la derecha del puntero', () => {
  assert.equal(resolveInsertIndex(MODULES, ['vco_1', 'vcf_1'], ['vcf_1'], []), 1);
  assert.equal(resolveInsertIndex(MODULES, ['vco_1', 'vcf_1'], ['vco_1'], []), 0);
});

test('resolveInsertIndex cae tras el ultimo modulo de la fila sin ids a la derecha', () => {
  assert.equal(resolveInsertIndex(MODULES, ['vco_1', 'vcf_1'], [], []), 2);
  assert.equal(resolveInsertIndex(MODULES, ['lfo_1'], [], []), 3);
});

test('resolveInsertIndex con fila vacia continua la fila anterior', () => {
  assert.equal(resolveInsertIndex(MODULES, [], [], ['vco_1']), 1);
  assert.equal(resolveInsertIndex(MODULES, [], [], ['vcf_1']), 2);
});

test('resolveInsertIndex sin fila ni fila anterior empieza el rack', () => {
  assert.equal(resolveInsertIndex(MODULES, [], [], []), 0);
});

test('resolveInsertIndex no rompe con un id que ya no esta en allModules', () => {
  assert.equal(resolveInsertIndex(MODULES, [], [], ['fantasma']), 0);
  assert.equal(resolveInsertIndex(MODULES, ['fantasma'], ['fantasma'], []), 0);
});

test('insertIndexAt: puntero a la izquierda del primer modulo inserta al principio', () => {
  const rows = [row([chassis('vco_1', 0), chassis('vcf_1', 20), chassis('lfo_1', 40)])];
  assert.equal(insertIndexAt(MODULES, rowsWrapOf(rows), rows[0], 2), 0);
});

test('insertIndexAt: puntero entre dos modulos inserta delante del de la derecha', () => {
  const rows = [row([chassis('vco_1', 0), chassis('vcf_1', 20), chassis('lfo_1', 40)])];
  assert.equal(insertIndexAt(MODULES, rowsWrapOf(rows), rows[0], 15), 1);
  assert.equal(insertIndexAt(MODULES, rowsWrapOf(rows), rows[0], 30), 2);
});

test('insertIndexAt: puntero a la derecha de toda la fila inserta al final de la fila', () => {
  const rows = [row([chassis('vco_1', 0), chassis('vcf_1', 20)])];
  assert.equal(insertIndexAt(MODULES, rowsWrapOf(rows), rows[0], 60), 2);
});

test('insertIndexAt: fila vacia usa el ultimo modulo de la fila anterior', () => {
  const rows = [row([chassis('vco_1', 0), chassis('vcf_1', 20)]), row([])];
  assert.equal(insertIndexAt(MODULES, rowsWrapOf(rows), rows[1], 0), 2);
});

test('insertIndexAt: fila vacia en la primera fila empieza el rack', () => {
  const rows = [row([])];
  assert.equal(insertIndexAt(MODULES, rowsWrapOf(rows), rows[0], 5), 0);
});

test('insertIndexAt: sin fila (hueco bajo el rack) va al final de allModules', () => {
  const rows = [row([chassis('vco_1', 0)])];
  assert.equal(insertIndexAt(MODULES, rowsWrapOf(rows), null, 0), 3);
});

test('insertIndexAt: sin contenedor consultable tambien va al final', () => {
  assert.equal(insertIndexAt(MODULES, {}, row([chassis('vco_1', 0)]), 100), 3);
});
