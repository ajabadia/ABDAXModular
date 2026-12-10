import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { pdIgnoredKind } from '../WebUI/src/io/pdTables.mjs';

const catalog = new Map(fs.readdirSync(path.resolve('specs/modules'))
  .filter((f) => f.endsWith('.module.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.resolve('specs/modules', f), 'utf8')))
  .map((spec) => [spec.id, spec]));
const canvas = (...lines) => ['#N canvas 0 0 600 400 12;', ...lines].join('\n');

test('clasifica GUI, mensaje/datos y directivas, y no reclama lo que tiene modulo', () => {
  const table = {
    gui: ['cnv', 'bng', 'tgl', 'floatatom', 'symbolatom', 'listbox'],
    message: ['t', 'pack', 'text', 'file', 'makefilename'],
    directive: ['print', 'loadbang', 'declare', 'array'],
  };
  for (const [kind, types] of Object.entries(table)) {
    for (const type of types) assert.equal(pdIgnoredKind(type), kind, `${type} debe ser ${kind}`);
  }
  // `metro` se resuelve a `clock_sync`: si estuviera en la tabla de mensajes seria codigo muerto.
  assert.equal(pdIgnoredKind('metro'), null, 'metro no es ruido');
  // E/S de audio sin modulo: hueco real. `readsf~` no es ruido porque mapea a `sample_player`.
  assert.equal(pdIgnoredKind('writesf~'), null, 'writesf~ es un hueco real');
  assert.equal(pdIgnoredKind('readsf~'), null, 'readsf~ lo resuelve la spec');
});

test('separa GUI, mensaje y directivas de los huecos reales y de DSP/aritmetica', () => {
  const pd = canvas(
    '#X obj 20 20 t b a;',
    '#X obj 20 50 pack 0 0;',
    '#X obj 20 80 set-dsp-tgl;',
    '#X obj 20 110 ../5.reference/set-dsp-tgl;',
    '#X obj 20 140 text define -g 10 10 10 10;',
    '#X obj 20 170 print;',
    '#X obj 20 180 floatatom;',
    '#X obj 20 190 loadbang;',
    '#X obj 20 200 array 64;',
    '#X obj 20 210 mystery_ext~;',
    '#X obj 20 220 == 2;',
    '#X obj 20 230 framp~;',
    '#X obj 20 240 writesf~ out.wav;',
  );
  const res = importPdToAbdmod(pd, catalog);
  assert.deepEqual(res.ignoredObjects.map((o) => `${o.type}:${o.kind}`), [
    't:message', 'pack:message', 'set-dsp-tgl:gui',
    '../5.reference/set-dsp-tgl:gui', 'text:message', 'print:directive',
    'floatatom:gui', 'loadbang:directive', 'array:directive',
  ]);
  assert.deepEqual(res.ignoredByKind, { message: 3, gui: 3, directive: 3 });
  assert.equal(res.ignoredCount, 9, 'el recuento acompana a la lista silenciada');
  assert.deepEqual(res.unsupportedObjects.map((o) => o.type), ['mystery_ext~', '==', 'framp~', 'writesf~']);
  assert.deepEqual(res.warnings, [
    'objeto Pd no soportado: mystery_ext~',
    'objeto Pd no soportado: ==',
    'objeto Pd no soportado: framp~',
    'objeto Pd no soportado: writesf~',
  ]);
});

test('agrupa los avisos restantes por tipo con su recuento', () => {
  const res = importPdToAbdmod(canvas(
    '#X obj 20 20 framp~;', '#X obj 20 40 framp~;',
    '#X obj 20 60 fiddle~;', '#X obj 20 80 mystery_ext~;',
  ), catalog);
  assert.deepEqual(res.unsupportedByType, [
    { type: 'framp~', count: 2 }, { type: 'fiddle~', count: 1 }, { type: 'mystery_ext~', count: 1 },
  ]);
  assert.deepEqual(res.warningGroups, [
    { message: 'objeto Pd no soportado: framp~', count: 2 },
    { message: 'objeto Pd no soportado: fiddle~', count: 1 },
    { message: 'objeto Pd no soportado: mystery_ext~', count: 1 },
  ]);
  assert.equal(res.warnings.length, 4, 'la lista plana se conserva por compatibilidad');
});
