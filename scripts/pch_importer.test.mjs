import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePchText, importPchToAbdmod } from '../WebUI/src/io/pchImporter.mjs';
import { importPchFile } from '../WebUI/src/preview/pchImportFlow.mjs';
import { nmScale, NM_MODULES } from '../WebUI/src/io/pchTables.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SAMPLES_DIR = path.join(ROOT, 'docs', 'temp', 'nm_samples');
const SPECS_DIR = path.join(ROOT, 'specs', 'modules');

function loadCatalog() {
  const map = new Map();
  for (const f of fs.readdirSync(SPECS_DIR)) {
    if (!f.endsWith('.module.json')) continue;
    const j = JSON.parse(fs.readFileSync(path.join(SPECS_DIR, f), 'utf8'));
    map.set(j.id, j);
  }
  return map;
}

const samples = () =>
  fs.readdirSync(SAMPLES_DIR).filter((f) => f.endsWith('.pch')).sort();

test('nmScale convierte valores 0..127 a rangos fisicos esperados', () => {
  assert.equal(nmScale.uni(0), 0);
  assert.equal(nmScale.uni(127), 1);
  assert.equal(nmScale.bi(64), 0);
  assert.ok(nmScale.bi(0) < -0.99);
  assert.equal(nmScale.raw(0, 4), 0);
  assert.equal(nmScale.raw(3, 4), 3, 'un parametro discreto del .pch no se escala sobre 0..127');
  assert.equal(nmScale.raw(127, 4), 4);
  assert.ok(nmScale.hz(0) >= 20 && nmScale.hz(127) <= 18000);
  assert.ok(nmScale.hz(64) > nmScale.hz(63));
  assert.ok(nmScale.timeSec(0) >= 0.001 && nmScale.timeSec(127) <= 10);
  assert.ok(nmScale.dB(127) <= 9 && nmScale.dB(0) >= -9);
});

test('NM_MODULES solo referencia modulos, puertos y parametros reales del catalogo', () => {
  const catalog = loadCatalog();
  for (const [typeId, def] of Object.entries(NM_MODULES)) {
    const spec = catalog.get(def.moduleId);
    assert.ok(spec, `typeId ${typeId}: ${def.moduleId} no existe en specs/modules`);
    const ins = new Set(spec.ports.filter((p) => p.direction === 'in').map((p) => p.id));
    const outs = new Set(spec.ports.filter((p) => p.direction === 'out').map((p) => p.id));
    for (const port of def.in || []) {
      if (port) assert.ok(ins.has(port), `typeId ${typeId}: ${def.moduleId} sin entrada ${port}`);
    }
    for (const port of def.out || []) {
      if (port) assert.ok(outs.has(port), `typeId ${typeId}: ${def.moduleId} sin salida ${port}`);
    }
    for (const rule of def.params || []) {
      if (!rule) continue;
      assert.ok(spec.params?.[rule[0]], `typeId ${typeId}: ${def.moduleId} sin parametro ${rule[0]}`);
      assert.equal(typeof rule[1], 'function', `typeId ${typeId}: ${rule[0]} sin escala`);
    }
    if (!def.split) continue;
    const split = catalog.get(def.split.moduleId);
    assert.ok(split, `typeId ${typeId}: ${def.split.moduleId} no existe en specs/modules`);
    const splitIns = new Set(split.ports.filter((p) => p.direction === 'in').map((p) => p.id));
    const splitOuts = new Set(split.ports.filter((p) => p.direction === 'out').map((p) => p.id));
    for (const port of Object.values(def.split.in || {})) {
      assert.ok(splitIns.has(port), `typeId ${typeId}: ${def.split.moduleId} sin entrada ${port}`);
    }
    for (const port of Object.values(def.split.out || {})) {
      assert.ok(splitOuts.has(port), `typeId ${typeId}: ${def.split.moduleId} sin salida ${port}`);
    }
    assert.ok(outs.has(def.split.internal[0]), `typeId ${typeId}: ${def.split.moduleId} sin origen interno`);
    assert.ok(splitIns.has(def.split.internal[1]), `typeId ${typeId}: ${def.split.moduleId} sin destino interno`);
  }
  for (const id of ['midi_cv', 'ring_mod', 'wavefolder', 'gate_and', 'graphic_eq', 'env_ahd', 'vocoder', 'bitcrusher']) {
    assert.ok(Object.values(NM_MODULES).some((d) => d.moduleId === id), `falta mapeo hacia ${id}`);
  }
});

test('parsePchText extrae areas 1 y 0, cables y nombres de FatSquare.pch', () => {
  const txt = fs.readFileSync(path.join(SAMPLES_DIR, 'FatSquare.pch'), 'utf8');
  const parsed = parsePchText(txt);
  assert.equal(parsed.version, 'Nord Modular patch 3.0');
  assert.ok(parsed.modules.some((m) => m.area === '1' && m.typeId === 63));
  assert.ok(parsed.modules.some((m) => m.area === '0' && m.typeId === 4));
  assert.ok(parsed.cables.length >= 10);
  assert.equal(parsed.namesByKey.get('1:2'), 'OscA1');
});

test('importPchToAbdmod convierte todas las muestras reales a .abdmod validos', () => {
  const catalog = loadCatalog();
  const files = samples();
  assert.ok(files.length >= 8, 'se requieren al menos 8 muestras .pch reales');
  for (const f of files) {
    const txt = fs.readFileSync(path.join(SAMPLES_DIR, f), 'utf8');
    const res = importPchToAbdmod(txt, catalog, { name: f.replace(/\.pch$/i, '') });
    assert.ok(res.mappedCount > 0, `${f} debe mapear al menos 1 modulo`);
    assert.ok(Array.isArray(res.warnings) && Array.isArray(res.unsupportedObjects));
    const v = parseAndValidateAbdmod(JSON.stringify(res.patch), catalog);
    assert.equal(v.ok, true, `${f} debe validar: ${(v.errors || []).join('; ')}`);
    const patch = typeof res.patch === 'string' ? JSON.parse(res.patch) : res.patch;
    const modules = patch.rack?.modules ?? patch.modules ?? [];
    assert.equal(modules.length, res.mappedCount, `${f} mappedCount no coincide con el rack`);
    const ids = new Set(modules.map((m) => m.instanceId));
    assert.equal(ids.size, modules.length, `${f} instancias duplicadas`);
    const inputs = (patch.cables || []).map((c) => `${c.to.instance}.${c.to.port}`);
    assert.equal(new Set(inputs).size, inputs.length, `${f} mas de un cable por entrada`);
  }
});

const rawCableRows = (txt) => {
  let sec = '';
  let n = 0;
  for (const line of txt.replace(/\r/g, '').split('\n')) {
    const s = line.trim();
    if (!s) continue;
    if (s.startsWith('[')) { sec = s; continue; }
    if (sec === '[CableDump]' && s.split(/\s+/).length >= 7) n++;
  }
  return n;
};

test('conserva todos los cables de [CableDump]: cada fila acaba en cable o en aviso', () => {
  const catalog = loadCatalog();
  const exact = [];
  for (const f of samples()) {
    const txt = fs.readFileSync(path.join(SAMPLES_DIR, f), 'utf8');
    const parsed = parsePchText(txt);
    assert.equal(parsed.cables.length, rawCableRows(txt), `${f}: el parser omite filas de [CableDump]`);
    const res = importPchToAbdmod(txt, catalog, { name: f });
    const patch = typeof res.patch === 'string' ? JSON.parse(res.patch) : res.patch;
    const externos = (patch.cables || []).filter((c) => !String(c.id).startsWith('pch_x_')).length;
    assert.equal(externos, res.cableCount, `${f}: cableCount no coincide con los cables del parche`);
    const mapeados = new Set(parsed.modules
      .filter((m) => NM_MODULES[m.typeId] && (!NM_MODULES[m.typeId].split || catalog.has(NM_MODULES[m.typeId].split.moduleId)))
      .map((m) => `${m.area}:${m.index}`));
    const sinModulo = parsed.cables.filter((c) => !mapeados.has(`${c.area}:${c.srcMod}`) || !mapeados.has(`${c.area}:${c.dstMod}`)).length;
    const conservation = res.cableCount + res.omittedCables + sinModulo;
    if (res.auxiliaryModules) assert.ok(conservation >= parsed.cables.length, `${f}: se pierden cables sin aviso`);
    else assert.equal(conservation, parsed.cables.length, `${f}: se pierden cables sin aviso`);
    assert.equal(res.warnings.length + res.infoPinLabels.length, res.omittedCables, `${f}: todo cable omitido avisa o se informa`);
    assert.equal(res.lostCables, res.warnings.length, `${f}: solo los cables que avisan cuentan como perdida`);
    if (!res.omittedCables && !sinModulo) exact.push(f);
  }
  assert.deepEqual(exact, ['B3bigPG+.pch', 'CommonThief.pch', 'CrazyVocoder.pch', 'FME-Bass.pch', 'FatSquare.pch']);
  const fme = importPchToAbdmod(fs.readFileSync(path.join(SAMPLES_DIR, 'FME-Bass.pch'), 'utf8'), catalog, { name: 'FME-Bass' });
  assert.equal(fme.cableCount, 25);
  assert.deepEqual(fme.warnings, []);
});

test('las 8 muestras mapean el 100% de sus modulos (incluido Constant #43 y DrumSynth #58)', () => {
  const catalog = loadCatalog();
  const missing = new Set();
  for (const f of samples()) {
    const res = importPchToAbdmod(fs.readFileSync(path.join(SAMPLES_DIR, f), 'utf8'), catalog, { name: f });
    for (const u of res.unsupportedObjects) missing.add(u.typeId);
  }
  assert.deepEqual([...missing], []);
});

test('importPchFile devuelve el patch serializado y el resumen para el aviso', () => {
  const catalog = loadCatalog();
  const txt = fs.readFileSync(path.join(SAMPLES_DIR, 'FatSquare.pch'), 'utf8');
  const res = importPchFile(txt, 'FatSquare.pch', catalog);
  assert.equal(res.ok, true);
  const patch = JSON.parse(res.patchText);
  assert.equal(patch.metadata.name, 'FatSquare');
  assert.match(res.summary, /^FatSquare: \d+ modulos y \d+ cables importados/);
  assert.equal(parseAndValidateAbdmod(res.patchText, catalog).ok, true);
});

test('importPchFile reporta el fallo sin repetir el nombre del fichero', () => {
  const res = importPchFile('[Header]\nVersion=Nord Modular patch 3.0\n[/Header]\n', 'vacio.pch', new Map());
  assert.equal(res.ok, false);
  assert.match(res.errors[0], /^Archivo \.pch sin modulos/);
  assert.doesNotMatch(res.errors[0], /vacio\.pch/);
});

test('cuenta aparte los cables que tocan un modulo sin mapear', () => {
  const txt = ['[ModuleDump]', '1', '1 63 0 0', '2 999 5 5', '[/ModuleDump]',
    '[CableDump]', '1', '0 1 1 1 2 1 0', '[/CableDump]', ''].join('\n');
  const res = importPchToAbdmod(txt, loadCatalog(), { name: 'parcial' });
  assert.deepEqual([res.mappedCount, res.cableCount, res.omittedCables, res.cablesToUnsupported], [1, 0, 0, 1]);
  assert.deepEqual(res.lostCablesByTypeId, { 999: 1 }, 'el cable se atribuye al modulo que falta');
});

test('un .pch 2.10 falla como formato antiguo, no como "sin modulos"', () => {
  const catalog = loadCatalog();
  const head = ['[Header]', 'Version=Nord Modular patch 2.10', '[/Header]', '[ModuleDump]', '0', '[/ModuleDump]', ''];
  const legacy = head.join('\n').replace(/\n/g, '\r\r');
  assert.throws(() => importPchToAbdmod(legacy, catalog, { name: 'legacy' }), /formato antiguo no soportado \(Nord Modular patch 2\.10\)/);
  const dropped = importPchFile(legacy, 'viejo.pch', catalog);
  assert.equal(dropped.ok, false);
  assert.match(dropped.errors[0], /formato antiguo no soportado/);
  assert.doesNotMatch(dropped.errors[0], /sin modulos/);
  // Un 2.x con dump legible se importa igual que un 3.x: el aviso es solo para los ilegibles.
  const readable = ['[Header]', 'Version=Nord Modular patch 2.10', '[/Header]', '[ModuleDump]', '1', '1 63 0 0', '[/ModuleDump]', ''].join('\r\r');
  assert.equal(importPchToAbdmod(readable, catalog, { name: 'v2' }).mappedCount, 1);
});
