import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';

// Humo de audio: parches Pd con forma musical que deben entrar como patch valido contra el
// catalogo real, llegar a `audio_out` y no avisar de nada que no sea un hueco declarado. Si el
// importador deja de mapear un objeto basico (`osc~`, `*~`, `dac~`, `vline~`, `metro`) o rompe un
// bus, esto lo dice antes que la app. `adsr` y `del` no son alias a proposito (ver pdTables.mjs).
const catalog = new Map(fs.readdirSync(path.resolve('specs/modules'))
  .filter((f) => f.endsWith('.module.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.resolve('specs/modules', f), 'utf8')))
  .map((spec) => [spec.id, spec]));

const importPd = (lines) => importPdToAbdmod(['#N canvas 0 0 600 400 12;', ...lines].join('\n'), catalog);

// Modulos que producen senal sin entrada: los unicos que pueden arrancar una ruta de audio.
const SOURCES = new Set(['vco', 'audio_in', 'noise_sh', 'pink_noise', 'noise_gauss', 'sample_player', 'macro_osc']);

/** Instancias de `audio_out` alcanzables desde un generador siguiendo los cables. */
const audioRoutes = (patch) => {
  const modules = patch.rack.modules;
  const moduleOf = new Map(modules.map((m) => [m.instanceId, m.moduleId]));
  const next = new Map();
  for (const cable of patch.cables) {
    const list = next.get(cable.from.instance) ?? [];
    list.push(cable.to.instance);
    next.set(cable.from.instance, list);
  }
  const reached = new Set();
  const queue = modules.filter((m) => SOURCES.has(m.moduleId)).map((m) => m.instanceId);
  while (queue.length > 0) {
    const id = queue.shift();
    if (reached.has(id)) continue;
    reached.add(id);
    for (const step of next.get(id) ?? []) queue.push(step);
  }
  return [...reached].filter((id) => moduleOf.get(id) === 'audio_out').length;
};

/** El patch importado pasa el validador del catalogo real y lleva audio a la salida. */
const checkMusical = (res) => {
  const checked = parseAndValidateAbdmod(res.patch, catalog);
  assert.deepEqual(checked.errors ?? [], []);
  assert.equal(checked.ok, true);
  assert.deepEqual(res.warnings, [], 'un parche musical limpio no debe avisar');
  assert.equal(res.unsupportedObjects.length, 0);
  assert.ok(audioRoutes(res.patch) > 0, 'la senal no llega a audio_out');
};

test('oscilador con envolvente y salida estereo importa sin avisos', () => {
  const res = importPd([
    '#X obj 20 20 osc~ 220;',
    '#X obj 20 60 *~;',
    '#X obj 120 20 vline~;',
    '#X obj 20 100 dac~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 3 0;',
  ]);
  assert.equal(res.mappedCount, 4);
  assert.deepEqual(res.patch.rack.modules.map((m) => m.moduleId), ['vco', 'vca', 'adsr', 'audio_out']);
  assert.equal(audioRoutes(res.patch), 1);
  checkMusical(res);
});

test('bus s~/r~ y envolvente disparada por reloj conservan la ruta hasta audio_out', () => {
  const res = importPd([
    '#X obj 20 20 osc~ 110;',
    '#X obj 20 60 *~;',
    '#X obj 20 100 s~ bus;',
    '#X obj 20 140 r~ bus;',
    '#X obj 20 180 dac~;',
    '#X obj 120 20 metro 500;',
    '#X obj 120 60 vline~;',
    '#X connect 0 0 1 0;',
    '#X connect 1 0 2 0;',
    '#X connect 3 0 4 0;',
    '#X connect 5 0 6 0;',
    '#X connect 6 0 1 1;',
  ]);
  assert.equal(res.busLinks, 1);
  assert.deepEqual(res.patch.rack.modules.map((m) => m.moduleId),
    ['vco', 'vca', 'audio_out', 'clock_sync', 'adsr']);
  assert.equal(audioRoutes(res.patch), 1);
  checkMusical(res);
});

test('del entra como gate_delay y su argumento se vuelve el parametro delay', () => {
  const res = importPd(['#X obj 20 20 del 250;']);
  assert.deepEqual(res.patch.rack.modules.map((m) => m.moduleId), ['gate_delay']);
  assert.deepEqual(res.patch.rack.modules[0].params, { delay: 250, length: 10 });
  assert.deepEqual(res.warnings, []);
  // Fuera de rango del spec: se limita al maximo en vez de viajar tal cual.
  assert.deepEqual(importPd(['#X obj 20 20 del 5000;']).patch.rack.modules[0].params, { delay: 2000, length: 10 });
});

test('adc~/dac~ canales 3..8 y rfft~[1] conectan; canales >=9 o readsf~[1] conservan su causa', () => {
  const res = importPd([
    '#X obj 20 20 osc~ 220;',
    '#X obj 20 60 dac~;',
    '#X obj 20 100 adc~;',
    '#X obj 20 140 rfft~;',
    '#X obj 120 20 dac~;',
    '#X obj 120 60 dac~;',
    '#X obj 120 100 readsf~;',
    '#X connect 0 0 1 0;',
    '#X connect 2 2 1 0;',
    '#X connect 2 8 1 0;',
    '#X connect 3 0 4 0;',
    '#X connect 3 1 5 1;',
    '#X connect 6 1 5 1;',
  ]);
  assert.equal(res.patch.rack.modules.some((m) => m.moduleId === 'audio_in_8'), true);
  assert.equal(res.patch.rack.modules.some((m) => m.moduleId === 'rfft'), true);
  assert.equal(res.patch.cables.some((c) => c.from.port === 'out_3'), true);
  assert.equal(res.patch.cables.some((c) => c.from.port === 'im'), true);
  assert.equal(res.dropped.port, 0, 'ninguno de los dos huecos es una fila que falte en PD_PORTS');
  assert.equal(res.dropped.multichannel, 1);
  assert.equal(res.dropped.noOutlet, 1);
  assert.deepEqual(res.droppedPorts.map(({ cause, type, index }) => `${cause}:${type}[${index}]`),
    ['multichannel:adc~[8]', 'noOutlet:readsf~[1]']);
  assert.deepEqual(res.warnings, [
    'cable Pd multicanal sin equivalente: adc~[8] -> dac~[0]',
    'cable Pd sin salida equivalente: readsf~[1] -> dac~[1]',
  ]);
  assert.ok(audioRoutes(res.patch) > 0);
  assert.equal(parseAndValidateAbdmod(res.patch, catalog).ok, true);
});
