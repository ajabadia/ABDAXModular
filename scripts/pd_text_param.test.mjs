// Texto de expr_audio en Pure Data: la formula viaja como argumento de `expr~` / `fexpr~`.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { emitPd } from '../WebUI/src/io/emitPd.mjs';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { resolveExport } from '../WebUI/src/io/resolveExport.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';

const catalog = new Map(fs.readdirSync(path.resolve('specs/modules'))
  .filter((file) => file.endsWith('.module.json'))
  .map((file) => JSON.parse(fs.readFileSync(path.resolve('specs/modules', file), 'utf8')))
  .map((spec) => [spec.id, spec]));

const patchWith = (textParams) => ({
  rack: { modules: [{ instanceId: 'f1', moduleId: 'expr_audio', params: {}, ...(textParams ? { textParams } : {}) }] },
  cables: [],
});

const objectLine = (pd) => pd.split('\n').find((line) => line.includes(' expr~'));
const imported = (line) => importPdToAbdmod(`#N canvas 0 0 400 300 12;\n${line}\n`, catalog).patch.rack.modules[0];

test('el export escribe la formula como argumento de expr~', () => {
  const graph = resolveExport({ catalog, patch: patchWith({ formula: 'sin($v1) * 0.5' }) });
  const pd = emitPd(graph);
  assert.equal(objectLine(pd), '#X obj 30 30 expr~ sin($v1) * 0.5;');
  assert.equal(resolveExport({ catalog, patch: patchWith({ formula: '1; 2' }) }).modules[0].textParams.formula, '1; 2');
});

test('un modulo sin texto no lleva argumentos y el texto largo se recorta a la linea', () => {
  assert.equal(objectLine(emitPd(resolveExport({ catalog, patch: patchWith(null) }))), '#X obj 30 30 expr~;');
  const long = 'a'.repeat(1500);
  const line = objectLine(emitPd(resolveExport({ catalog, patch: patchWith({ formula: long }) })));
  assert.equal(line.endsWith(';'), true);
});

test('el import lee la formula de expr~ y de fexpr~', () => {
  assert.deepEqual(imported('#X obj 10 10 expr~ sin($v1) * 0.5;').textParams, { formula: 'sin($v1) * 0.5' });
  assert.deepEqual(imported('#X obj 10 10 fexpr~ $x1 + $y1;').textParams, { formula: '$x1 + $y1' });
  assert.equal(imported('#X obj 10 10 fexpr~ $x1 + $y1;').moduleId, 'expr_audio');
  assert.equal(imported('#X obj 10 10 fexpr~ $x1 + $y1;').textParams.formula, '$x1 + $y1');
  assert.equal(imported('#X obj 10 10 expr~;').textParams, undefined);
});

test('el viaje export -> import conserva la formula', () => {
  const formula = 'tanh($v1 * 2) - 0.25';
  const pd = emitPd(resolveExport({ catalog, patch: patchWith({ formula }) }));
  assert.equal(imported(objectLine(pd)).textParams.formula, formula);
});

test('el validador acepta solo texto declarado y dentro de maxLength', () => {
  const patch = (textParams) => importPdToAbdmod(`#N canvas 0 0 400 300 12;\n#X obj 10 10 expr~ $v1;\n`, catalog).patch;
  const withText = (textParams) => {
    const copy = structuredClone(patch());
    copy.rack.modules[0].textParams = textParams;
    return copy;
  };
  assert.equal(parseAndValidateAbdmod(patch(), catalog).ok, true);
  assert.equal(parseAndValidateAbdmod(withText({ formula: 'a'.repeat(1024) }), catalog).ok, true);
  assert.match(parseAndValidateAbdmod(withText({ formula: 'a'.repeat(1025) }), catalog).errors.join('\n'), /pasa de 1024 caracteres/);
  assert.match(parseAndValidateAbdmod(withText({ nope: 'x' }), catalog).errors.join('\n'), /no declara ese parametro de texto/);
  assert.match(parseAndValidateAbdmod(withText({ formula: 7 }), catalog).errors.join('\n'), /se esperaba texto/);
});
