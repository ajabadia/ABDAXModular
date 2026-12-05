// Prueba el indexador de la coleccion .pch sobre un directorio temporal (sin _RESOURCES).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditArchive, buildReport, catalogIds, loadModuleNames, mappingGaps, normalizePch, run, sha256 } from './nm_archive_audit.mjs';
import { unlockRanking } from './lib/nmUnlock.mjs';
import { NM_MODULES } from '../WebUI/src/io/pchTables.mjs';

// Dos modulos mapeados (Keyboard #63 y OscA #7) y un cable.
const READY = [
  '[Header]',
  'Version=Nord Modular patch 3.0',
  '[/Header]',
  '[ModuleDump]',
  '1',
  '1 63 0 0',
  '2 7 5 5',
  '[/ModuleDump]',
  '[CableDump]',
  '0 1 1 0 2 1 0',
  '[/CableDump]',
  '',
].join('\n');

// Solo un bloque que no esta en NM_MODULES (#999).
const PARTIAL = [
  '[Header]',
  'Version=Nord Modular patch 3.0',
  '[/Header]',
  '[ModuleDump]',
  '1',
  '1 999 0 0',
  '[/ModuleDump]',
  '',
].join('\n');

const XML = [
  '<?xml version="1.0" encoding="utf-8"?>',
  '<modules>',
  '  <module component-id="m7" index="7" name="OscA" fullname="Oscillator A" category="Oscillator" />',
  '  <module component-id="m999" index="999" name="Rare &amp; Odd" fullname="Rare" category="Legacy" />',
  '</modules>',
  '',
].join('\n');

function makeFixture(context) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nm-audit-'));
  context.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const archive = path.join(dir, 'archive');
  fs.mkdirSync(path.join(archive, '011_patches'), { recursive: true });
  fs.mkdirSync(path.join(archive, '015_workshops'), { recursive: true });
  fs.writeFileSync(path.join(archive, '011_patches', 'ready.pch'), READY, 'utf8');
  // Mismo patch que READY: solo cambian CRLF, espacios de linea y el salto final.
  fs.writeFileSync(path.join(archive, '015_workshops', 'ready_copia.pch'), `  ${READY.replace(/\n/g, '  \r\n')}\r\n`, 'utf8');
  fs.writeFileSync(path.join(archive, '015_workshops', 'partial.pch'), PARTIAL, 'utf8');
  fs.writeFileSync(path.join(dir, 'modules.xml'), XML, 'utf8');
  fs.writeFileSync(path.join(archive, 'notas.txt'), 'no es un patch', 'utf8');
  const specsDir = path.join(dir, 'specs');
  fs.mkdirSync(specsDir, { recursive: true });
  const mapped = new Set(Object.values(NM_MODULES).flatMap((def) => [def.moduleId, def.split?.moduleId]).filter(Boolean));
  for (const id of mapped) fs.writeFileSync(path.join(specsDir, `${id}.module.json`), JSON.stringify({ id }), 'utf8');
  return { dir, archive, modulesXml: path.join(dir, 'modules.xml'), specsDir };
}

test('normaliza CRLF y espacios antes de hashear', () => {
  const a = sha256(normalizePch(READY));
  const b = sha256(normalizePch(` ${READY.replace(/\n/g, '  \r\n')}\r\n`));
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, sha256(normalizePch(PARTIAL)));
});

test('distingue el typeId sin mapear del moduleId ausente, sin abortar', (context) => {
  const { archive, modulesXml, specsDir } = makeFixture(context);
  fs.writeFileSync(path.join(archive, '011_patches', 'ahd.pch'), '[ModuleDump]\n1\n9 46 0 0\n[/ModuleDump]\n', 'utf8');
  assert.deepEqual(mappingGaps(catalogIds(specsDir)), []);
  assert.equal(auditArchive({ dir: archive, modulesXml, specsDir }).rankedMissing.length, 1, 'con el catalogo completo solo falta #999');

  fs.rmSync(path.join(specsDir, 'env_ahd.module.json'));
  assert.deepEqual(mappingGaps(catalogIds(specsDir)), ['#46 AHD -> env_ahd']);
  const result = auditArchive({ dir: archive, modulesXml, specsDir });
  const gap = result.rankedMissing.find((row) => row.typeId === 46);
  assert.deepEqual(
    { reason: gap.reason, moduleId: gap.moduleId, patches: gap.patches },
    { reason: 'catalog', moduleId: 'env_ahd', patches: 1 },
  );
  assert.equal(result.summary.missingUnmapped, 1);
  assert.equal(result.summary.missingCatalog, 1);
  assert.match(buildReport(result), /\| 46 \|.*\| moduleId ausente: `env_ahd` \|/);
});

test('deduplica por hash y calcula ready100 y los typeId que faltan', (context) => {
  const { archive, modulesXml, specsDir } = makeFixture(context);
  const result = auditArchive({ dir: archive, modulesXml, specsDir });

  assert.equal(result.summary.files, 3, 'solo cuenta .pch, no el .txt');
  assert.equal(result.summary.unique, 2);
  assert.equal(result.summary.duplicates, 1);
  assert.equal(result.summary.ready100, 1);
  assert.equal(result.summary.partial, 1);
  assert.equal(result.summary.empty, 0);
  assert.equal(result.summary.readyPct, 50);

  const ready = result.patches.find((entry) => entry.path.endsWith('011_patches/ready.pch'));
  assert.equal(ready.category, '011_patches');
  assert.equal(ready.modules, 2);
  assert.equal(ready.mappedCount, 2);
  assert.deepEqual(ready.missingTypeIds, []);
  assert.equal(ready.cableCount, 1);
  assert.equal(ready.ready100, true);
  assert.equal(NM_MODULES[63].moduleId, 'midi_cv');
  assert.equal(NM_MODULES[7].moduleId, 'vco');

  const partial = result.patches.find((entry) => entry.path.endsWith('partial.pch'));
  assert.equal(partial.category, '015_workshops');
  assert.equal(partial.modules, 1);
  assert.equal(partial.mappedCount, 0);
  assert.deepEqual(partial.missingTypeIds, [999]);
  assert.equal(partial.ready100, false);

  assert.equal(result.rankedMissing.length, 1);
  assert.deepEqual(
    { typeId: result.rankedMissing[0].typeId, name: result.rankedMissing[0].name, category: result.rankedMissing[0].category, patches: result.rankedMissing[0].patches },
    { typeId: 999, name: 'Rare & Odd', category: 'Legacy', patches: 1 },
  );
});

test('el ranking ordena por patches unicos y suma apariciones', (context) => {
  const { archive, modulesXml, specsDir } = makeFixture(context);
  fs.writeFileSync(path.join(archive, '011_patches', 'doble.pch'), `${PARTIAL}[ParameterDump]\n1\n1 999 0 0\n[/ParameterDump]\n`, 'utf8');
  const result = auditArchive({ dir: archive, modulesXml, specsDir });
  assert.equal(result.summary.files, 4);
  assert.equal(result.summary.unique, 3, 'el patch con ParameterDump distinto no es duplicado');
  assert.equal(result.rankedMissing[0].patches, 2);
  assert.equal(result.rankedMissing[0].occurrences, 2);
});

test('loadModuleNames lee index, name y category del xml y decodifica entidades', (context) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nm-xml-'));
  context.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'modules.xml');
  fs.writeFileSync(file, XML, 'utf8');
  const names = loadModuleNames(file);
  assert.deepEqual(names.get(7), { name: 'OscA', category: 'Oscillator' });
  assert.deepEqual(names.get(999), { name: 'Rare & Odd', category: 'Legacy' });
  assert.deepEqual([...loadModuleNames(path.join(dir, 'nope.xml'))], []);
});

test('el ranking de desbloqueo mide la distancia a listo y la ganancia de los primeros bloques', () => {
  const mk = (ids, ready = false) => ({ missingTypeIds: ids, ready100: ready });
  const patches = [mk([]), mk([1], true), mk([1]), mk([2]), mk([2, 3]), mk([2, 3, 4]), mk([4, 5, 6, 7])];
  const r = unlockRanking(patches);
  assert.deepEqual(r.distance, { one: 3, two: 1, three: 1, beyond: 1 });
  assert.deepEqual(r.ranking.map((row) => [row.typeId, row.patches]), [[1, 2], [2, 1]]);
  assert.deepEqual([r.ready, r.chosen, r.gain, r.readyAfter], [1, [1, 2], 3, 4]);
});

test('el informe resume las cifras y el top 20', (context) => {
  const { archive, modulesXml, specsDir } = makeFixture(context);
  const report = buildReport(auditArchive({ dir: archive, modulesXml, specsDir }), { generatedAt: '2026-01-01' });
  assert.match(report, /^# Nord Modular G1: bloques que faltan por implementar/);
  assert.match(report, /Ficheros `\.pch`: \*\*3\*\* · unicos \(SHA-256 normalizado\): \*\*2\*\* \(1 duplicados\)/);
  assert.match(report, /modulos soportados: \*\*1\*\* \(50 %/);
  assert.match(report, /\| 1 \| 999 \| Rare & Odd \| Legacy \| sin mapear \| 1 \| 1 \| 50\.0 % \|/);
  assert.match(report, /_audit\.mjs` el 2026-01-01 sobre/);
  assert.match(report, /## Ranking de desbloqueo/);
  assert.match(report, /Nombre \| Categoria \| Cobertura \| Cierra \| Listo acumulado/);
});

test('run escribe el indice y el informe donde se le pide', (context) => {
  const { dir, archive, modulesXml } = makeFixture(context);
  const out = path.join(dir, 'out', 'nm_archive_index.json');
  const report = path.join(dir, 'out', 'report.md');
  assert.equal(run(['--dir', archive, '--out', out, '--report', report, '--modules-xml', modulesXml]), 0);

  const index = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.equal(index.summary.unique, 2);
  assert.equal(index.patches.length, 2);
  assert.ok(index.patches.every((entry) => /^[0-9a-f]{64}$/.test(entry.hash)));
  assert.equal(typeof index.patches[0].ready100, 'boolean');
  assert.ok(fs.readFileSync(report, 'utf8').includes('## Top 20'));
  assert.equal(run(['--nope']), 2);
});

test('los dos ficheros cumplen <200 lineas, LF, sin BOM y 0 emojis', () => {
  const emoji = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const name of ['nm_archive_audit.mjs', 'nm_archive_audit.test.mjs']) {
    const file = path.join(path.dirname(fileURLToPath(import.meta.url)), name);
    const bytes = fs.readFileSync(file);
    assert.notEqual(bytes[0], 0xef, `${name}: BOM`);
    const text = bytes.toString('utf8');
    assert.equal(text.includes('\r'), false, `${name}: CRLF`);
    assert.equal(emoji.test(text), false, `${name}: emoji`);
    assert.ok(text.split('\n').length - 1 < 200, `${name}: demasiadas lineas`);
  }
});
