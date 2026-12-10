import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCatalog, readPatch } from './export/resolveExportGraph.mjs';
import { SIGNAL_TYPES, buildMatrixModel, toggleMatrixCell } from './patchbay_matrix_spike.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = loadCatalog(path.join(root, 'specs/modules'));
const fixture = (name) => readPatch(path.join(root, 'specs/fixtures', `${name}.abdmod`));
const clone = (value) => JSON.parse(JSON.stringify(value));
const keys = (entries) => entries.map((entry) => entry.key);
const inputCables = (cables, to) => cables.filter((cable) => cable.to.instance === to.instance && cable.to.port === to.port);

test('buildMatrixModel ordena filas y columnas por rack en classic_mono_bass', () => {
  const patch = fixture('classic_mono_bass');
  const model = buildMatrixModel(patch, catalog);
  assert.equal(model.counts.cables, 10);
  assert.equal(model.cells.length, 10);
  assert.deepEqual(model.orphans, []);
  assert.deepEqual(model.conflicts, []);
  assert.deepEqual(keys(model.rows), [
    'm_midi.v_oct', 'm_midi.gate', 'm_vco.out', 'm_mixer.out',
    'm_vcf.out', 'm_adsr.env_out', 'm_vca.out', 'm_vu.thru',
  ]);
  assert.deepEqual(keys(model.columns), [
    'm_vco.v_oct', 'm_mixer.in_1', 'm_vcf.in', 'm_vcf.cutoff_cv', 'm_adsr.gate',
    'm_vca.in', 'm_vca.cv', 'm_vu.in', 'm_out.in_l', 'm_out.in_r',
  ]);
});

test('las celdas marcan connected, normalled y signalType con metadatos del catalogo', () => {
  const model = buildMatrixModel(fixture('classic_mono_bass'), catalog);
  for (const cell of model.cells) {
    assert.equal(cell.connected, true);
    assert.equal(SIGNAL_TYPES.includes(cell.signalType), true, cell.signalType);
  }
  const normalled = model.cells.filter((cell) => cell.normalled);
  assert.deepEqual(normalled.map((cell) => cell.row), ['m_vco.out', 'm_vca.out']);
  assert.equal(model.counts.normalled, 2);
  const cell = model.cells.find((entry) => entry.row === 'm_adsr.env_out' && entry.column === 'm_vcf.cutoff_cv');
  assert.equal(cell.signalType, 'cv');
  assert.equal(cell.cableId, 'c05');
  const row = model.rows.find((entry) => entry.key === 'm_midi.v_oct');
  assert.equal(row.moduleName, 'ABD MIDI to CV');
  assert.equal(row.label, 'V/OCT');
});

test('construye la matriz de lfo_sweep_pad con fan-out libre y sin conflictos', () => {
  const model = buildMatrixModel(fixture('lfo_sweep_pad'), catalog);
  assert.equal(model.cells.length, 12);
  assert.deepEqual(model.conflicts, []);
  assert.equal(model.counts.normalled, 1);
  const fanOut = (row) => model.cells.filter((cell) => cell.row === row).map((cell) => cell.column);
  assert.deepEqual(fanOut('m_midi.v_oct'), ['m_vco1.v_oct', 'm_vco2.v_oct']);
  assert.deepEqual(fanOut('m_vu.thru'), ['m_out.in_l', 'm_out.in_r']);
});

test('filtra celdas por signalType y reduce los ejes a lo visible', () => {
  const patch = fixture('classic_mono_bass');
  const expected = { audio: 6, cv: 3, gate: 1, trig: 0 };
  for (const type of SIGNAL_TYPES) {
    const model = buildMatrixModel(patch, catalog, { signalType: type });
    assert.equal(model.counts.cells, expected[type], `${type}: ${model.counts.cells}`);
    assert.equal(model.cells.every((cell) => cell.signalType === type), true, `${type}: celdas de otro tipo`);
    assert.equal(model.rows.length, new Set(model.cells.map((cell) => cell.row)).size);
  }
  const gate = buildMatrixModel(patch, catalog, { signalType: 'gate' });
  assert.deepEqual(keys(gate.rows), ['m_midi.gate']);
  assert.deepEqual(keys(gate.columns), ['m_adsr.gate']);
});

test('filtra por moduleId y muestra tanto el fan-in como el fan-out del modulo', () => {
  const model = buildMatrixModel(fixture('classic_mono_bass'), catalog, { moduleId: 'm_vcf' });
  assert.equal(model.counts.cells, 3);
  assert.deepEqual(keys(model.rows), ['m_mixer.out', 'm_vcf.out', 'm_adsr.env_out']);
  assert.deepEqual(keys(model.columns), ['m_vcf.in', 'm_vcf.cutoff_cv', 'm_vca.in']);
  assert.deepEqual(model.filters, { signalType: null, moduleId: 'm_vcf' });
});

test('toggleMatrixCell crea un cable nuevo sin tocar el patch original', () => {
  const patch = fixture('lfo_sweep_pad');
  const before = clone(patch.cables);
  const result = toggleMatrixCell(patch, 'm_lfo.out', 'm_vcf.res_cv', { catalog });
  assert.equal(result.action, 'connected');
  assert.deepEqual(result.removed, []);
  assert.deepEqual(result.cable, {
    id: 'c13', from: { instance: 'm_lfo', port: 'out' }, to: { instance: 'm_vcf', port: 'res_cv' }, color: null, normalled: false,
  });
  assert.equal(result.cables.length, 13);
  assert.equal(inputCables(result.cables, { instance: 'm_vcf', port: 'res_cv' }).length, 1);
  assert.deepEqual(patch.cables, before, 'toggleMatrixCell muto el patch');
  assert.notEqual(result.cables, patch.cables);
});

test('toggleMatrixCell sustituye un cable normalled en el mismo destino', () => {
  const patch = fixture('classic_mono_bass');
  const result = toggleMatrixCell(patch, 'm_midi.vel', { instance: 'm_vu', port: 'in' }, { catalog });
  assert.equal(result.action, 'replaced');
  assert.deepEqual(result.removed, ['c08']);
  assert.equal(result.cable.id, 'c11');
  assert.equal(result.cables.length, 10);
  const intoVu = inputCables(result.cables, { instance: 'm_vu', port: 'in' });
  assert.equal(intoVu.length, 1);
  assert.deepEqual(intoVu[0].from, { instance: 'm_midi', port: 'vel' });
  assert.equal(intoVu[0].normalled, false);
});

test('toggleMatrixCell desconecta un cable existente y respeta 1 cable por entrada', () => {
  const patch = fixture('classic_mono_bass');
  const result = toggleMatrixCell(patch, 'm_vco.out', 'm_mixer.in_1', { catalog });
  assert.equal(result.action, 'disconnected');
  assert.deepEqual(result.removed, ['c03']);
  assert.equal(result.cable, null);
  assert.equal(result.cables.length, 9);
  assert.deepEqual(inputCables(result.cables, { instance: 'm_mixer', port: 'in_1' }), []);
  const perInput = new Map();
  for (const cable of result.cables) {
    const key = `${cable.to.instance}.${cable.to.port}`;
    perInput.set(key, (perInput.get(key) ?? 0) + 1);
  }
  assert.equal([...perInput.values()].every((count) => count === 1), true);
});

test('detecta conflictos de entrada multiple y cables huerfanos fuera del catalogo', () => {
  const patch = clone(fixture('classic_mono_bass'));
  patch.cables.push({
    id: 'c11',
    from: { instance: 'm_adsr', port: 'env_out' },
    to: { instance: 'm_vcf', port: 'in' },
    color: null,
    normalled: false,
  });
  patch.cables.push({
    id: 'c12',
    from: { instance: 'm_midi', port: 'mod' },
    to: { instance: 'm_nope', port: 'in' },
    color: null,
    normalled: false,
  });
  const model = buildMatrixModel(patch, catalog);
  assert.equal(model.counts.orphans, 1);
  assert.equal(model.orphans[0].id, 'c12');
  assert.deepEqual(model.conflicts, [{ column: 'm_vcf.in', signalType: 'audio', cableIds: ['c04', 'c11'] }]);
  assert.equal(model.counts.cells, 11);
});

test('toggleMatrixCell rechaza instancias desconocidas y puertos identicos', () => {
  const patch = fixture('classic_mono_bass');
  assert.throws(() => toggleMatrixCell(patch, 'm_nope.out', 'm_vcf.in', { catalog }), /instancia desconocida: m_nope/);
  assert.throws(() => toggleMatrixCell(patch, 'm_vcf.out', 'm_vcf.out', { catalog }), /no se conecta consigo mismo/);
});

test('toggleMatrixCell valida los puertos contra la spec y su direccion', () => {
  const patch = fixture('classic_mono_bass');
  assert.throws(() => toggleMatrixCell(patch, 'm_nope.out', 'm_vcf.in'), /necesita el catalogo/);
  assert.throws(() => toggleMatrixCell(patch, 'm_vcf.inventado', 'm_vca.in', { catalog }),
    /puerto de salida desconocido: m_vcf.inventado/);
  assert.throws(() => toggleMatrixCell(patch, 'm_vcf.out', 'm_vca.inventado', { catalog }),
    /puerto de entrada desconocido: m_vca.inventado/);
  // Un puerto real pero de la direccion contraria tampoco vale como celda.
  assert.throws(() => toggleMatrixCell(patch, 'm_vcf.in', 'm_vca.in', { catalog }),
    /puerto de salida desconocido: m_vcf.in/);
  assert.throws(() => toggleMatrixCell(patch, 'm_vcf.out', 'm_vca.out', { catalog }),
    /puerto de entrada desconocido: m_vca.out/);
  const ok = toggleMatrixCell(patch, 'm_midi.vel', 'm_vu.in', { catalog });
  assert.equal(ok.action, 'replaced');
});

test('scripts nuevos: LF puro, sin BOM y por debajo de 200 lineas', () => {
  for (const relative of ['scripts/patchbay_matrix_spike.mjs', 'scripts/patchbay_matrix_spike.test.mjs']) {
    const bytes = fs.readFileSync(path.join(root, relative));
    const text = bytes.toString('utf8');
    assert.equal(text.includes('\r'), false, `${relative} usa CRLF`);
    assert.equal(bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), false, `${relative} tiene BOM`);
    assert.ok(text.split('\n').length - 1 < 200, `${relative} supera las 200 lineas`);
  }
});
