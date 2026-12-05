// Regresion del parser .axo: las secciones autocerrantes (<inlets/>, <attribs/>)
// no deben consumir el resto del objeto.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { parseAxo } from './ksoloti_axo_parser.mjs';
import { bomCheck, lfCheck, lineLimit } from './ksoloti_index_helpers.mjs';

const SELF_CLOSING_INLETS_FIXTURE = [
  '<objdefs>',
  '<obj.normal id="pink" library="test">',
  '<sDescription>self closing inlets</sDescription>',
  '<inlets/>',
  '<outlets>',
  '<frac32buffer.bipolar name="out" description="noise out" noLabel="true"/>',
  '</outlets>',
  '<params>',
  '<frac32.u.map name="gain" description="level"/>',
  '</params>',
  '<attribs/>',
  '</obj.normal>',
  '</objdefs>',
].join(String.fromCharCode(10));

const SELF_CLOSING_ATTRIBS_FIXTURE = [
  '<objdefs>',
  '<obj.normal id="attribs first" library="test">',
  '<sDescription>empty attribs before params</sDescription>',
  '<inlets>',
  '<frac32 name="in" description="input signal"/>',
  '</inlets>',
  '<attribs/>',
  '<params>',
  '<frac32.s.map name="pitch" description="pitch"/>',
  '<frac32.u.map name="level" description="level"/>',
  '</params>',
  '<outlets>',
  '<frac32 name="out" description="output signal"/>',
  '</outlets>',
  '</obj.normal>',
  '</objdefs>',
].join(String.fromCharCode(10));

const parseOne = (raw, id) => {
  const parsed = parseAxo(raw, 'test-fixture-lib');
  const items = Array.isArray(parsed) ? parsed : [parsed];
  const item = items.find((i) => i && i.id === id);
  assert.ok(item, `no se encontro el objeto "${id}"`);
  return item;
};

// Los puertos se comparan por tag+name: el escaner de atributos actual solo
// guarda el primero de cada nodo, asi que description siempre llega vacia.
const portKinds = (ports) => ports.map((p) => [p.tag, p.name]);

test('parseAxo: <inlets/> autocerrado no se come los outlets siguientes', () => {
  const item = parseOne(SELF_CLOSING_INLETS_FIXTURE, 'pink');
  assert.deepStrictEqual(item.inlets, []);
  assert.deepStrictEqual(portKinds(item.outlets), [['frac32buffer.bipolar', 'out']]);
});

test('parseAxo: <inlets/> autocerrado no se come params ni attribs posteriores', () => {
  const item = parseOne(SELF_CLOSING_INLETS_FIXTURE, 'pink');
  assert.deepStrictEqual(portKinds(item.params), [['frac32.u.map', 'gain']]);
  assert.deepStrictEqual(item.attribs, []);
});

test('parseAxo: <attribs/> autocerrado antes de <params> no se come los params', () => {
  const item = parseOne(SELF_CLOSING_ATTRIBS_FIXTURE, 'attribs first');
  assert.deepStrictEqual(item.attribs, []);
  assert.deepStrictEqual(portKinds(item.params), [
    ['frac32.s.map', 'pitch'],
    ['frac32.u.map', 'level'],
  ]);
  assert.deepStrictEqual(portKinds(item.outlets), [['frac32', 'out']]);
  assert.deepStrictEqual(portKinds(item.inlets), [['frac32', 'in']]);
});

test('parseAxo: un fichero con CR suelto o CRLF devuelve los mismos objetos que en LF', () => {
  const lf = parseAxo(SELF_CLOSING_ATTRIBS_FIXTURE, 'test-fixture-lib');
  const cr = parseAxo(SELF_CLOSING_ATTRIBS_FIXTURE.replace(/\n/g, '\r'), 'test-fixture-lib');
  const crlf = parseAxo(SELF_CLOSING_ATTRIBS_FIXTURE.replace(/\n/g, '\r\n'), 'test-fixture-lib');
  assert.ok(Array.isArray(cr), 'CR suelto no debe devolver null');
  assert.ok(Array.isArray(crlf), 'CRLF no debe devolver null');
  assert.deepStrictEqual(cr, lf);
  assert.deepStrictEqual(crlf, lf);
  assert.deepStrictEqual(portKinds(cr[0].params), [
    ['frac32.s.map', 'pitch'],
    ['frac32.u.map', 'level'],
  ]);
});

test('scripts/ksoloti_axo_parser.mjs cumple reglas LF/BOM/lineas (<200)', () => {
  bomCheck('scripts/ksoloti_axo_parser.mjs');
  lfCheck('scripts/ksoloti_axo_parser.mjs');
  lineLimit('scripts/ksoloti_axo_parser.mjs', 200);
});
