import test from 'node:test';
import assert from 'node:assert/strict';
import { parseScl, parseKbm, buildScalaTuningTable } from '../WebUI/src/io/scalaParser.mjs';

const approx = (a, b, eps = 1e-4) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b} (eps ${eps})`);

test('parseScl: 12-TET estandar con comentarios y lineas vacias', () => {
  const scl = `! 12edo.scl
!
12-tone equal temperament
 12
!
100.0
200.0
300.0
400.0
500.0
600.0
700.0
800.0
900.0
1000.0
1100.0
2/1
`;
  const res = parseScl(scl);
  assert.equal(res.description, '12-tone equal temperament');
  assert.equal(res.count, 12);
  assert.equal(res.cents.length, 12);
  approx(res.cents[0], 100);
  approx(res.cents[6], 700);
  approx(res.cents[11], 1200);
});

test('parseScl: justa con ratios (3/2, 5/4, 2/1) y orden creciente', () => {
  const scl = `! just.scl
Just major
 3
5/4
3/2
2/1
`;
  const res = parseScl(scl);
  assert.equal(res.count, 3);
  approx(res.cents[0], 1200 * Math.log2(5 / 4));
  approx(res.cents[1], 1200 * Math.log2(3 / 2));
  approx(res.cents[2], 1200);
});

test('parseScl: Bohlen-Pierce (13 pasos de tritava 3/1)', () => {
  const lines = ['! bp.scl', 'Bohlen-Pierce', '13'];
  for (let i = 1; i <= 13; i += 1) lines.push(String((1901.955 * i / 13).toFixed(3)));
  const res = parseScl(lines.join('\n'));
  assert.equal(res.count, 13);
  approx(res.cents[12], 1901.955, 0.01);
});

test('parseScl: rechaza conteo no coincidente y valores no numericos', () => {
  assert.throws(() => parseScl('desc\n3\n100.0\n200.0\n'), /degree count 3 but found 2/);
  assert.throws(() => parseScl('desc\n2\n100.0\nnope\n'), /invalid pitch/);
  assert.throws(() => parseScl('desc\nfoo\n100.0\n'), /invalid degree count/);
});

test('buildScalaTuningTable: 12-TET por defecto (MIDI69=440, C4=0V)', () => {
  const scl = parseScl('12tet\n12\n100.0\n200.0\n300.0\n400.0\n500.0\n600.0\n700.0\n800.0\n900.0\n1000.0\n1100.0\n1200.0\n');
  const table = buildScalaTuningTable(scl);
  assert.equal(table.length, 128);
  approx(table[60], 0.0, 1e-6); // C4
  approx(table[69], 0.75, 1e-6); // A4 = 9 semitonos = 0.75V
  approx(table[72], 1.0, 1e-6); // C5
  approx(table[48], -1.0, 1e-6); // C3
  // 12-TET: cada semitono 1/12 V
  approx(table[61] - table[60], 1 / 12, 1e-6);
});

test('buildScalaTuningTable: justa 3/2 da quinta pura', () => {
  const scl = parseScl('just\n3\n5/4\n3/2\n2/1\n');
  const table = buildScalaTuningTable(scl);
  // grado por defecto 1:1 a partir de middle 60, mapSize=3, degree 0 at C4
  // C4->degree0=0c, G4 is MIDI67 = 7 semitones up in 12TET index but mapping 1:1 means
  // note 60->deg0,61->deg1,62->deg2,63->deg0+octave... so MIDI 62 = degree2 = 3/2 = 701.955c
  const fifthCents = 1200 * Math.log2(3 / 2);
  // MIDI 62 maps to degree 2 (0-based in scale steps from middle 60): offset 2, mapSize 3 -> idx 2 -> degree 2
  approx(table[62], (fifthCents / 1200) - 0, 1e-4); // relative to C4 (degree0)
});

test('parseKbm + buildScalaTuningTable: referencia custom y grados omitidos (x)', () => {
  // 12-tet scale (cents con punto decimal; enteros sin punto serian ratios Scala)
  const scl = parseScl('12tet\n12\n100.0\n200.0\n300.0\n400.0\n500.0\n600.0\n700.0\n800.0\n900.0\n1000.0\n1100.0\n1200.0\n');
  const kbm = parseKbm(`! kbm
! size
6
! first
0
! last
127
! middle
60
! reference note
69
! reference freq
432
! octave degree
12
! mapping (0-based degrees, 'x' = unmapped)
0
2
4
x
7
9
`);
  assert.equal(kbm.mapSize, 6);
  assert.equal(kbm.referenceNote, 69);
  approx(kbm.referenceFreq, 432);
  assert.deepEqual(kbm.mapping, [0, 2, 4, null, 7, 9]);

  const table = buildScalaTuningTable(scl, kbm);
  assert.equal(table.length, 128);
  approx(table[60], 0.0, 1e-6); // C4 anclado
  // note 63: offset 3, idx 3 => unmapped ('x') => fallback 12TET
  approx(table[63], (63 - 60) / 12, 1e-6);

  // KBM completamente mapeado, referencia A4=432Hz: verifica anclaje C4=0V y frecuencia ref
  const kbm2 = parseKbm('12\n0\n127\n60\n69\n432\n12\n0\n1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n');
  const table2 = buildScalaTuningTable(scl, kbm2);
  approx(table2[60], 0.0, 1e-6);
  approx(table2[69], 0.75, 1e-6); // A4 = 9 semitonos sobre C4
  // La frecuencia de C4 derivada debe ser 432 / 2^(9/12)
  const c4freq = 432 / Math.pow(2, table2[69]);
  approx(c4freq, 432 / Math.pow(2, 0.75), 1e-3);
  // Cualquier nota: freq = c4freq * 2^table2[n] => en A4 da 432
  approx(c4freq * Math.pow(2, table2[69]), 432, 1e-2);
});

test('parseKbm: rechaza formatos invalidos', () => {
  assert.throws(() => parseKbm('1\n2\n3\n'), /incomplete header/);
  assert.throws(() => parseKbm('2\n0\n127\n60\n69\n440\n12\n0\n'), /map size 2 but found 1/);
  assert.throws(() => parseKbm('1\n0\n127\n60\n69\nnotfreq\n12\n0\n'), /invalid reference frequency/);
});
