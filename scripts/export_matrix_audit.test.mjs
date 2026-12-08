import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_PATHS,
  auditExports,
  buildPatch,
  makeIndexResolver,
  parseAxp,
  verifyAxp,
} from './export_matrix_audit.mjs';
import { loadCatalog } from './export/resolveExportGraph.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const matrix = auditExports();
const catalog = loadCatalog(DEFAULT_PATHS.modulesDir);
const index = JSON.parse(fs.readFileSync(DEFAULT_PATHS.indexFile, 'utf8'));
const resolve = makeIndexResolver(index);
const row = (id) => matrix.rows.find((entry) => entry.moduleId === id);

test('la matriz cubre los 201 manifiestos y sus tres perfiles', () => {
  assert.equal(matrix.total, 201);
  assert.equal(matrix.rows.length, 201);
  assert.deepEqual([...matrix.rows.map((entry) => entry.moduleId)].sort(), [...catalog.keys()].sort());
  assert.deepEqual(matrix.profiles, { desktop_only: 93, portable: 102, visual_thru: 6 });
});

test('ningun modulo lanza excepcion al resolver y emitir', () => {
  const fallos = matrix.rows.filter((entry) => entry.error).map((entry) => `${entry.moduleId}: ${entry.error}`);
  assert.deepEqual(fallos, []);
  assert.equal(matrix.rows.every((entry) => entry.axpObjects > 0), true, 'todo patch debe emitir al menos midi_cv/audio_out');
});

test('los 93 desktop_only avisan de forma explicita y no emiten su objeto', () => {
  const desktop = matrix.rows.filter((entry) => entry.profile === 'desktop_only');
  assert.equal(desktop.length, 93);
  for (const entry of desktop) {
    assert.equal(entry.desktopAviso, true, `${entry.moduleId}: sin aviso`);
    assert.equal(entry.axpObject, null, `${entry.moduleId}: no debe emitir objeto .axp`);
  }
});

test('los 102 portable emiten su objeto .axp a partir del mini-patch', () => {
  const portable = matrix.rows.filter((entry) => entry.profile === 'portable');
  assert.equal(portable.length, 102);
  for (const entry of portable) {
    assert.equal(entry.axpObject, entry.axoloti, `${entry.moduleId}: objeto .axp inesperado`);
    assert.ok(entry.axpObjects >= 2, `${entry.moduleId}: faltan objetos`);
  }
});

test('cada objeto, inlet y outlet emitido se contrasta con ksoloti_index.json', () => {
  assert.equal(matrix.rows.every((entry) => entry.axpObjects > 0), true);
  assert.deepEqual(matrix.problems, []);
  assert.deepEqual(row('comparator_logic').problems, []);
  assert.equal(row('comparator_logic').axpObject, 'math/GT');
  assert.deepEqual(row('vcf').problems, []);
  assert.equal(row('vcf').axpObject, 'filter/vcf');
});

test('verifyAxp detecta types, inlets y outlets fuera del indice', () => {
  const xml = [
    '<patch-1.0 appVersion="1.1.0">',
    '   <obj type="filter/vcf" name="m">',
    '   <obj type="math/nope" name="x">',
    '   <nets>',
    '      <net><source obj="m" outlet="bogus"/><dest obj="m" inlet="frequency"/></net>',
    '   </nets>',
    '</patch-1.0>',
  ].join('\n');
  const parsed = parseAxp(xml);
  assert.deepEqual(parsed.objects, [
    { type: 'filter/vcf', name: 'm' },
    { type: 'math/nope', name: 'x' },
  ]);
  const { problems } = verifyAxp(xml, resolve);
  assert.deepEqual(problems, [
    { kind: 'type', detail: 'math/nope' },
    { kind: 'outlet', object: 'm', type: 'filter/vcf', detail: 'bogus' },
  ]);
  assert.deepEqual(verifyAxp('<patch-1.0><obj type="filter/vcf" name="m"/></patch-1.0>', resolve).problems, []);
});

test('el mini-patch conecta midi_cv, el modulo y audio_out', () => {
  const patch = buildPatch('vcf', catalog);
  assert.deepEqual(patch.rack.modules.map((entry) => entry.instanceId), ['src', 'm', 'dst']);
  assert.deepEqual(patch.cables.map((cable) => cable.id), ['c_in', 'c_out']);
  assert.equal(patch.cables[0].to.instance, 'm');
  assert.equal(patch.cables[1].to.instance, 'dst');
  const sourceOnly = buildPatch('audio_in', catalog);
  assert.deepEqual(sourceOnly.rack.modules.map((entry) => entry.instanceId), ['src', 'm', 'dst']);
  assert.equal(sourceOnly.cables.some((cable) => cable.id === 'c_monitor'), true);
  const midi = buildPatch('midi_cv', catalog);
  assert.deepEqual(midi.rack.modules.map((entry) => entry.instanceId), ['m', 'dst']);
});

test('el .pd cubre los modulos con objeto y omite los 74 sin puredata', () => {
  const conPd = matrix.rows.filter((entry) => entry.profile === 'portable' && entry.puredata);
  assert.equal(conPd.length, 27);
  for (const entry of conPd) assert.ok(entry.pdObjects >= 2, `${entry.moduleId}: .pd vacio`);
  assert.equal(matrix.rows.filter((entry) => entry.profile === 'portable' && !entry.puredata).length, 75);
  assert.equal(row('clock_divider').puredata, null);
  // Sin export.puredata, pero con alias Pd (bangdiv): el .pd lo emite para el round-trip.
  assert.equal(row('clock_divider').pdObjects, 3);
});

test('los tres ficheros de la auditoria cumplen <200 lineas, LF y sin BOM', () => {
  const files = ['scripts/export_matrix_audit.mjs', 'scripts/export_matrix_audit.test.mjs', 'docs/export-matrix-55.md'];
  for (const relative of files) {
    const buffer = fs.readFileSync(path.join(root, relative));
    assert.equal(buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf, false, `${relative}: BOM`);
    const text = buffer.toString('utf8');
    assert.equal(text.includes('\r'), false, `${relative}: CRLF`);
    const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
    assert.ok(lines < 200, `${relative}: ${lines} lineas`);
    assert.equal(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(text), false, `${relative}: emoji`);
  }
});
