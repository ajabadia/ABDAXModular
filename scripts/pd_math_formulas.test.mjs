// Objetos matematicos de Pd que caben en expr_audio con una formula fija.
// No hay puertos nuevos: 1 o 2 entradas entran en `in`/`in_2` y la salida sale por `out`.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';
import { PD_FORMULAS, pdFormulaFor } from '../WebUI/src/io/pdMathFormulas.mjs';
import { PD_ALIASES, PD_PORTS } from '../WebUI/src/io/pdTables.mjs';

const catalog = new Map(fs.readdirSync(path.resolve('specs/modules'))
  .filter((f) => f.endsWith('.module.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.resolve('specs/modules', f), 'utf8')))
  .map((spec) => [spec.id, spec]));
const canvas = (...lines) => ['#N canvas 0 0 600 400 12;', ...lines].join('\n');

test('cada formula usa solo variables y funciones de expr_audio', () => {
  const allowed = /^[\$\w\s()+\-*/.,]+$/;
  for (const formula of Object.values(PD_FORMULAS)) assert.match(formula, allowed);
  const names = new Set(Object.values(PD_FORMULAS).join(' ').match(/[a-z]+(?=\()/g) ?? []);
  for (const fn of names) assert.ok(['sqrt', 'abs', 'exp', 'log'].includes(fn), `funcion no soportada: ${fn}`);
  for (const vars of Object.values(PD_FORMULAS).join(' ').match(/\$\w+/g)) assert.ok(['$v1', '$v2'].includes(vars));
});

test('pow~ toma el exponente del argumento o de la segunda entrada', () => {
  assert.equal(pdFormulaFor({ type: 'pow~', args: ['2'] }), 'exp(log($v1) * 2)');
  assert.equal(pdFormulaFor({ type: 'pow~', args: [] }), 'exp(log($v1) * $v2)');
  assert.equal(pdFormulaFor({ type: 'sqrt~' }), 'sqrt($v1)');
  assert.equal(pdFormulaFor({ type: 'osc~' }), null);
});

test('sqrt~, min~ y pow~ entran como expr_audio con su formula y pasan a desktop_only', () => {
  const res = importPdToAbdmod(canvas(
    '#X obj 20 20 osc~ 440;',
    '#X obj 20 60 sqrt~;',
    '#X obj 20 90 osc~ 220;',
    '#X obj 120 20 min~;',
    '#X obj 120 60 pow~ 3;',
    '#X obj 220 20 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 2 0 3 1;',
    '#X connect 3 0 5 0;',
    '#X connect 4 0 5 1;',
  ), catalog);
  const math = res.patch.rack.modules.filter((m) => m.moduleId === 'expr_audio');
  assert.deepEqual(math.map((m) => m.textParams.formula), ['sqrt($v1)', '($v1 + $v2 - abs($v1 - $v2)) / 2', 'exp(log($v1) * 3)']);
  assert.deepEqual(res.unsupportedObjects, []);
  assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true);
  // expr_audio es desktop_only: el patch importado pierde la exportacion a hardware.
  assert.equal(catalog.get('expr_audio').export.profile, 'desktop_only');
  assert.deepEqual(PD_PORTS.expr_audio, { in: ['in', 'in_2'], out: ['out'] });
  assert.equal(PD_ALIASES['min~'], 'expr_audio');
  // rmstodb~ queda fuera: sus dB pasan del tope de +-8 del motor.
  assert.equal(PD_ALIASES['rmstodb~'], undefined);
});

test('aritmetica de control (+ - * / max min pow abs clip sqrt dbtorms) entra en expr_audio', () => {
  assert.equal(pdFormulaFor({ type: '+', args: ['5'] }), '$v1 + 5');
  assert.equal(pdFormulaFor({ type: '+', args: [] }), '$v1 + $v2');
  assert.equal(pdFormulaFor({ type: '*', args: ['-0.5'] }), '$v1 * (-0.5)');
  assert.equal(pdFormulaFor({ type: 'max', args: ['0'] }), '($v1 + 0 + abs($v1 - 0)) / 2');
  assert.equal(pdFormulaFor({ type: 'clip', args: ['0', '1'] }), '(((($v1 + 0 + abs($v1 - 0)) / 2) + 1 - abs((($v1 + 0 + abs($v1 - 0)) / 2) - 1)) / 2)'.slice(1, -1));
  const res = importPdToAbdmod(canvas(
    '#X obj 20 20 osc~ 440;',
    '#X obj 20 60 * 0.5;',
    '#X obj 20 100 + 0.1;',
    '#X obj 20 140 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
    '#X connect 2 0 3 0;',
  ), catalog);
  const math = res.patch.rack.modules.filter((m) => m.moduleId === 'expr_audio');
  assert.deepEqual(math.map((m) => m.textParams.formula), ['$v1 * 0.5', '$v1 + 0.1']);
  assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true);
});
