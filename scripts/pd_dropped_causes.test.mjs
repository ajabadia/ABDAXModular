import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { pdPortGapCause } from '../WebUI/src/io/pdTables.mjs';
import { countPortGap, portGapText } from './pd_archive_audit_tables.mjs';

const catalog = new Map(fs.readdirSync(path.resolve('specs/modules'))
  .filter((f) => f.endsWith('.module.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.resolve('specs/modules', f), 'utf8')))
  .map((spec) => [spec.id, spec]));

test('clasifica cada cable perdido por causa', () => {
  const pd = [
    '#N canvas 0 0 800 500 12;',
    '#X obj 20 20 osc~ 440;', '#X obj 20 40 framp~;',
    '#X obj 20 60 osc~ 220;', '#X obj 20 80 dac~;',
    '#X obj 20 100 r~ foo;', '#X obj 20 120 framp~;',
    '#X obj 20 140 t b a;', '#X obj 20 160 s ctrl;',
    '#X obj 20 180 framp~;', '#X obj 20 200 s~ busY;',
    '#X obj 20 220 r~ busY;', '#X obj 20 240 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 2 2 3 0;',
    '#X connect 4 0 5 0;',
    '#X connect 6 0 7 0;',
    '#X connect 8 0 9 0;',
    '#X connect 10 0 11 0;',
  ].join('\n');
  const res = importPdToAbdmod(pd, catalog);
  // osc~ -> framp~ (sin mapear), osc~[2] inexistente (solo tiene out y sub_out), r~ hacia destino sin mapear,
  // s/r de control y s~ desde objeto sin mapear.
  assert.deepEqual(res.dropped, {
    unmapped: 1, port: 1, multichannel: 0, noOutlet: 0, controlInlet: 0, busTarget: 1, busSource: 1, controlBus: 1, dangling: 0,
  });
  assert.equal(Object.values(res.dropped).reduce((a, b) => a + b, 0), 5);
  // El r~ sin fuentes no pierde cable: solo queda sin enlace.
  assert.equal(res.busLinks, 0);
  assert.equal(res.patch.cables.length, 0);
  // El lado que falla se guarda para saber que tabla mirar (aqui, el outlet inexistente del osc~).
  assert.deepEqual(res.droppedPorts.map(({ side, type, index }) => `${side}:${type}[${index}]`), ['out:osc~[2]']);
});

test('separa el hueco de tabla del puerto que el catalogo no puede representar', () => {
  // Una fila nueva en PD_PORTS arregla lo primero; lo segundo pide un modulo nuevo.
  assert.equal(pdPortGapCause('osc~', 'out', 2), 'port');
  assert.equal(pdPortGapCause('rfft~', 'in', 1), 'port');
  assert.equal(pdPortGapCause('adc~', 'out', 7), 'multichannel');
  assert.equal(pdPortGapCause('dac~', 'in', 2), 'multichannel');
  assert.equal(pdPortGapCause('readsf~', 'out', 1), 'noOutlet');
  // `vcf~` ya no pierde la salida 1: va por PD_MULTI_OUT a multimode_svf.
  assert.equal(pdPortGapCause('rev2~', 'out', 3), 'noOutlet');
  assert.equal(pdPortGapCause('rev3~', 'out', 3), 'noOutlet');
});

test('el desglose de puertos agrupa por causa, tipo y outlet', () => {
  const gaps = new Map();
  countPortGap(gaps, { side: 'out', type: 'readsf~', index: 1, cause: 'noOutlet' });
  countPortGap(gaps, { side: 'out', type: 'readsf~', index: 1, cause: 'noOutlet' });
  countPortGap(gaps, { side: 'in', type: 'dac~', index: 2, cause: 'multichannel' });
  countPortGap(gaps, { side: 'both', type: 'rfft~', index: 1, cause: 'noOutlet' });
  countPortGap(gaps, { side: 'out', type: 'osc~', index: 2 });
  assert.equal(portGapText(gaps), 'noOutlet:readsf~.out#1(2) multichannel:dac~.in#2(1) noOutlet:rfft~.both#1(1) port:osc~.out#2(1)');
});

test('los inlets de control no se cuentan como puerto inexistente', () => {
  // metro[1] es tempo, slop~[1..4] son limites y estado, clip~[1..2] son minimo y maximo.
  const pd = [
    '#N canvas 0 0 800 500 12;',
    '#X obj 20 20 osc~ 440;', '#X obj 20 40 metro 500;',
    '#X obj 20 60 slop~ 1 2;', '#X obj 20 80 clip~ -1 1;',
    '#X connect 0 0 1 1;',
    '#X connect 0 0 2 1;',
    '#X connect 2 0 3 1;',
    '#X connect 0 0 2 0;',
  ].join('\n');
  const res = importPdToAbdmod(pd, catalog);
  assert.equal(res.dropped.controlInlet, 3);
  assert.equal(res.dropped.port, 0);
  assert.equal(res.patch.cables.length, 1);
  assert.deepEqual(res.droppedPorts.map(({ side, type, index, cause }) => `${cause}:${side}:${type}[${index}]`),
    ['controlInlet:in:metro[1]', 'controlInlet:in:slop~[1]', 'controlInlet:in:clip~[1]']);
  assert.equal(pdPortGapCause('slop~', 'in', 4), 'controlInlet');
  assert.equal(pdPortGapCause('vu', 'in', 1), 'controlInlet');
  assert.equal(pdPortGapCause('clip~', 'in', 2), 'controlInlet');
  assert.equal(pdPortGapCause('clip~', 'in', 0), 'port');
  assert.equal(pdPortGapCause('slop~', 'out', 4), 'port');
});

test('los caminos de bus guardan pareja y causa de cada hueco', () => {
  // Los cuatro conectores fallan por puerto: dos salen hacia un bus, dos llegan desde un bus.
  const pd = [
    '#N canvas 0 0 800 500 12;',
    '#X obj 20 20 osc~ 440;', '#X obj 20 40 s~ busA;',
    '#X obj 20 60 r~ busA;', '#X obj 20 80 slewlim~ 0.1;',
    '#X obj 20 100 snake~ in;', '#X obj 20 120 snake~ out;',
    '#X obj 20 140 clip~ -1 1;',
    '#X connect 0 2 1 0;',
    '#X connect 2 0 3 1;',
    '#X connect 3 1 4 0;',
    '#X connect 5 0 6 2;',
  ].join('\n');
  const res = importPdToAbdmod(pd, catalog);
  assert.equal(res.dropped.port, 3);
  assert.equal(res.dropped.controlInlet, 1);
  assert.equal(res.droppedPorts.length, 4);
  assert.deepEqual(res.droppedPorts.map(({ cause, side, type, index, pair }) => `${cause}:${side}:${type}[${index}] ${pair}`), [
    'port:out:osc~[2] osc~[2]->s~[0]',
    'port:in:slewlim~[1] r~[0]->slewlim~[1]',
    'port:out:slewlim~[1] slewlim~[1]->snake~[0]',
    'controlInlet:in:clip~[2] snake~[0]->clip~[2]',
  ]);
  for (const gap of res.droppedPorts) assert.ok(gap.cause && gap.pair, 'hueco sin causa o pareja');
});

test('el total de puertos del archivo coincide con el detalle', (t) => {
  // El archivo que destapo el fallo: tres cords hacia `s~` sumaban puerto sin guardar pareja.
  const file = path.resolve('D:/desarrollos/ABDSynths/_RESOURCES/puredata/pure-data-master/doc/5.reference/expr-help.pd');
  if (!fs.existsSync(file)) { t.skip('archivo Pd no disponible'); return; }
  const res = importPdToAbdmod(fs.readFileSync(file, 'utf8'), catalog);
  const portCauses = res.dropped.port + res.dropped.multichannel + res.dropped.noOutlet + res.dropped.controlInlet;
  assert.equal(portCauses, res.droppedPorts.length);
  for (const gap of res.droppedPorts) assert.ok(gap.cause && gap.pair, 'hueco sin causa o pareja');
});

test('la linea de causas del audit nombra las tres causas de puerto', () => {
  // Con `puerto inexistente 0` a secas, los 95 cables que pasan a multicanal/sin salida parecen
  // una mejora de cobertura. La linea debe dar los tres recuentos juntos.
  const src = fs.readFileSync(path.resolve('scripts/pd_archive_audit.mjs'), 'utf8');
  const line = src.split('\n').find((l) => l.includes('perdidos por causa'));
  for (const label of ['sin mapear', 'puerto inexistente', 'multicanal', 'sin salida', 'inlet de control']) {
    assert.ok(line?.includes(label), `la linea de causas no nombra ${label}`);
  }
});
