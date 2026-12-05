// Seleccion multiple del rack: interseccion de rectangulos, ids tocados, alternado con Shift y las
// acciones en lote (borrar y duplicar) que Delete/Backspace y Ctrl+D aplican de una vez.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cableIdsInRect, idsInRect, normalizeRect, pointInRect, rectsIntersect, segmentHitsRect, toggleId } from '../WebUI/src/preview/rackSelection.mjs';
import { cableIdsTouching, cablesToDelete, duplicateModules, withoutModules } from '../WebUI/src/preview/moduleEditActions.mjs';

const BOX = { left: 0, top: 0, right: 100, bottom: 100 };
const rect = (id, left, top, right, bottom) => ({ id, left, top, right, bottom });

test('normalizeRect ordena las esquinas sin importar la direccion del arrastre', () => {
  assert.deepEqual(normalizeRect(10, 20, 4, 8), { left: 4, top: 8, right: 10, bottom: 20 });
  assert.deepEqual(normalizeRect(4, 8, 10, 20), { left: 4, top: 8, right: 10, bottom: 20 });
  assert.deepEqual(normalizeRect(5, 5, 5, 5), { left: 5, top: 5, right: 5, bottom: 5 }, 'un clic sin arrastre no explota');
});

test('rectsIntersect exige solape real: tocar el borde no selecciona', () => {
  assert.equal(rectsIntersect(rect('a', 10, 10, 20, 20), BOX), true, 'contenido dentro');
  assert.equal(rectsIntersect(rect('a', 90, 90, 140, 140), BOX), true, 'solape parcial');
  assert.equal(rectsIntersect(rect('a', 100, 10, 140, 20), BOX), false, 'borde derecho compartido');
  assert.equal(rectsIntersect(rect('a', 10, 100, 20, 140), BOX), false, 'borde inferior compartido');
  assert.equal(rectsIntersect(rect('a', 200, 200, 240, 240), BOX), false, 'fuera');
});

test('rectsIntersect devuelve true cuando la caja contiene al modulo', () => {
  assert.equal(rectsIntersect(rect('a', 40, 40, 60, 60), BOX), true, 'el modulo pequeno tambien entra');
});

test('idsInRect devuelve solo los modulos tocados, en orden del DOM', () => {
  const rects = [rect('vco_1', 0, 0, 10, 10), rect('vcf_1', 200, 0, 210, 10), rect('lfo_1', 90, 90, 120, 120)];
  assert.deepEqual(idsInRect(rects, BOX), ['vco_1', 'lfo_1']);
  assert.deepEqual(idsInRect(rects, rect('x', 500, 500, 600, 600)), []);
  assert.deepEqual(idsInRect([], BOX), []);
});

// El marquee no llega a pintar caja antes del umbral de 4 px, pero si lo hiciera se comporta como
// un punto: solo toca el modulo que contiene ese punto.
test('una caja de area cero equivale a un punto', () => {
  assert.deepEqual(idsInRect([rect('a', 0, 0, 10, 10)], normalizeRect(5, 5, 5, 5)), ['a']);
  assert.deepEqual(idsInRect([rect('a', 0, 0, 10, 10)], normalizeRect(50, 50, 50, 50)), []);
});

const MODULES = [{ instanceId: 'vco_1' }, { instanceId: 'vcf_1' }, { instanceId: 'lfo_1' }];
const CABLES = [
  { id: 'a', from: { instance: 'vco_1', port: 'out' }, to: { instance: 'vcf_1', port: 'in' } },
  { id: 'b', from: { instance: 'lfo_1', port: 'out' }, to: { instance: 'vcf_1', port: 'cutoff' } },
  { id: 'c', from: { instance: 'mix_1', port: 'out' }, to: { instance: 'out_1', port: 'in' } },
];

test('withoutModules quita el lote y conserva el resto en orden sin mutar la entrada', () => {
  assert.deepEqual(withoutModules(MODULES, ['vcf_1']).map((m) => m.instanceId), ['vco_1', 'lfo_1']);
  assert.deepEqual(withoutModules(MODULES, ['vco_1', 'lfo_1']).map((m) => m.instanceId), ['vcf_1']);
  assert.equal(withoutModules(MODULES, []).length, 3);
  assert.equal(withoutModules(MODULES, ['fantasma']).length, 3, 'un id ausente no borra nada');
  assert.equal(MODULES.length, 3, 'la entrada queda intacta');
});

test('cableIdsTouching devuelve los cables con un extremo en el lote', () => {
  assert.deepEqual(cableIdsTouching(CABLES, ['vcf_1']), ['a', 'b'], 'entrada y salida cuentan');
  assert.deepEqual(cableIdsTouching(CABLES, ['lfo_1', 'mix_1']), ['b', 'c']);
  assert.deepEqual(cableIdsTouching(CABLES, []), []);
  assert.deepEqual(cableIdsTouching(undefined, ['vcf_1']), []);
});

test('borrar un lote deja un solo estado coherente: modulos y cables se van juntos', () => {
  const ids = ['vcf_1', 'lfo_1'];
  const keep = withoutModules(MODULES, ids).map((m) => m.instanceId);
  const gone = cableIdsTouching(CABLES, ids);
  assert.deepEqual(keep, ['vco_1']);
  assert.deepEqual(gone, ['a', 'b']);
  assert.deepEqual(CABLES.filter((c) => !gone.includes(c.id)).map((c) => c.id), ['c'], 'solo sobrevive el cable ajeno al lote');
});

test('duplicateModules reutiliza duplicateModule y clona el lote con ids unicos', () => {
  const specs = new Map([['vco', { id: 'vco', metadata: { rack: { hp: 10 } } }]]);
  const modules = [{ instanceId: 'vco_1', moduleId: 'vco', params: { tune: 3 }, skin: 'juno' }];
  const clones = duplicateModules(['vco_1', 'fantasma'], modules, specs);
  assert.equal(clones.length, 1, 'se salta los ids que ya no existen');
  assert.equal(clones[0].instanceId, 'vco_2');
  assert.deepEqual(clones[0].params, { tune: 3 }, 'copia parametros');
  assert.equal(clones[0].hp, 10, 'toma el hp del spec');
  assert.equal(modules.length, 2, 'el clon queda en allModules');
});

test('duplicateModules numera el lote completo sin colisiones', () => {
  const specs = new Map([['vco', { id: 'vco', metadata: { rack: { hp: 8 } } }]]);
  const modules = [{ instanceId: 'vco_1', moduleId: 'vco', params: {} }, { instanceId: 'vcf_1', moduleId: 'vco', params: {} }];
  const clones = duplicateModules(['vco_1', 'vcf_1'], modules, specs);
  assert.deepEqual(clones.map((c) => c.instanceId), ['vco_2', 'vco_3'], 'orden del lote, ids unicos');
  assert.equal(new Set(modules.map((m) => m.instanceId)).size, modules.length, 'sin duplicados en el rack');
});

test('toggleId alterna sin mutar la lista original', () => {
  const ids = ['vco_1'];
  assert.deepEqual(toggleId(ids, 'vcf_1'), ['vco_1', 'vcf_1']);
  assert.deepEqual(toggleId(ids, 'vco_1'), []);
  assert.deepEqual(ids, ['vco_1'], 'la entrada queda intacta');
  assert.deepEqual(toggleId(undefined, 'x'), ['x']);
});

// Cableado: el marquee tambien cae sobre cables, y el tramo cuenta aunque sus muestras queden fuera.
const CABLE_A = { id: 'a', points: [{ x: 0, y: 50 }, { x: 50, y: 50 }, { x: 100, y: 50 }] };
const CABLE_B = { id: 'b', points: [{ x: 200, y: 0 }, { x: 200, y: 50 }, { x: 200, y: 100 }] };

test('pointInRect incluye los bordes para que una caja de area cero toque el cable', () => {
  assert.equal(pointInRect({ x: 50, y: 50 }, BOX), true);
  assert.equal(pointInRect({ x: 0, y: 100 }, BOX), true, 'esquina incluida');
  assert.equal(pointInRect({ x: 101, y: 50 }, BOX), false);
});

test('segmentHitsRect detecta el tramo que cruza la caja sin muestras dentro', () => {
  assert.equal(segmentHitsRect({ x: -50, y: 50 }, { x: 150, y: 50 }, BOX), true, 'cruza de lado a lado');
  assert.equal(segmentHitsRect({ x: 10, y: 10 }, { x: 20, y: 20 }, BOX), true, 'dentro');
  assert.equal(segmentHitsRect({ x: -50, y: -50 }, { x: -10, y: -10 }, BOX), false, 'fuera por la esquina');
  assert.equal(segmentHitsRect({ x: 100, y: 200 }, { x: 100, y: 120 }, BOX), false, 'paralelo al borde derecho');
  assert.equal(segmentHitsRect({ x: 40, y: 40 }, { x: 40, y: 40 }, BOX), true, 'un punto fijo vale como tramo');
});

test('cableIdsInRect selecciona solo los cables que pasan por el marquee', () => {
  assert.deepEqual(cableIdsInRect([CABLE_A, CABLE_B], BOX), ['a']);
  assert.deepEqual(cableIdsInRect([CABLE_A, CABLE_B], normalizeRect(190, 10, 210, 40)), ['b']);
  assert.deepEqual(cableIdsInRect([CABLE_A, CABLE_B], normalizeRect(500, 500, 600, 600)), []);
  assert.deepEqual(cableIdsInRect([], BOX), []);
  assert.deepEqual(cableIdsInRect([{ id: 'z' }], BOX), [], 'un cable sin muestrear no explota');
});

test('cablesToDelete une los cables elegidos con los que tocan el lote de modulos', () => {
  assert.deepEqual(cablesToDelete(CABLES, { cables: ['c'] }), ['c'], 'borrado solo de cables');
  assert.deepEqual(cablesToDelete(CABLES, { modules: ['vcf_1'] }), ['a', 'b'], 'los cables del modulo caen con el');
  assert.deepEqual(cablesToDelete(CABLES, { modules: ['vcf_1'], cables: ['c', 'a'] }), ['c', 'a', 'b'], 'sin ids repetidos');
  assert.deepEqual(cablesToDelete(CABLES, {}), []);
  assert.deepEqual(cablesToDelete(undefined, { cables: ['x'] }), ['x']);
});
