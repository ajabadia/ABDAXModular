// [ParameterDump] no guarda el parametro custom de display ("freq display units", class="custom"):
// medido en las 8 muestras, el numero de valores de cada linea coincide con los parametros reales de
// modules.xml, asi que el indice 0 del dump es el primer parametro real. Estos casos fijan ese
// alineamiento (y la escala de los discretos) contra valores concretos de muestras reales.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePchText, importPchToAbdmod } from '../WebUI/src/io/pchImporter.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SAMPLES_DIR = path.join(ROOT, 'docs', 'temp', 'nm_samples');
const SPECS_DIR = path.join(ROOT, 'specs', 'modules');

const loadCatalog = () => {
  const map = new Map();
  for (const f of fs.readdirSync(SPECS_DIR)) {
    if (!f.endsWith('.module.json')) continue;
    const spec = JSON.parse(fs.readFileSync(path.join(SPECS_DIR, f), 'utf8'));
    map.set(spec.id, spec);
  }
  return map;
};

const importSample = (file) => {
  const text = fs.readFileSync(path.join(SAMPLES_DIR, file), 'utf8');
  const res = importPchToAbdmod(text, loadCatalog(), { name: file.replace(/\.pch$/i, '') });
  return res.patch;
};

const modulesOf = (patch, moduleId) => (patch.rack?.modules ?? patch.modules ?? []).filter((m) => m.moduleId === moduleId);

test('OscA de FatSquare toma coarse, fine, pulse width y waveform de sus indices reales', () => {
  // [ParameterDump] area 1, modulo 2 (tipo 7): 64 64 0 90 3 127 22 0 44 0
  const osc = modulesOf(importSample('FatSquare.pch'), 'vco').find((m) => m.params.waveform === 3);
  assert.ok(osc, 'debe existir el OscA con waveform 3');
  assert.equal(osc.params.coarse, 0, 'freq coarse (64) del indice 0 = 0 semitonos');
  assert.equal(osc.params.fine, 0, 'freq fine (64) del indice 1 = 0 cent');
  assert.equal(osc.params.pulse_width, 0.7087, 'Pulse width (90) del indice 3');
});

test('los parametros discretos (waveform) se leen como valor directo, no escalados 0..127', () => {
  const patch = importSample('FatSquare.pch');
  const waves = modulesOf(patch, 'vco').map((m) => m.params.waveform);
  assert.ok(waves.includes(3), 'waveform 3 del dump debe llegar como 3 (valor 3 de 0..3 en modules.xml)');
  assert.ok(waves.every((w) => w <= 3), `waveform fuera de rango: ${waves.join(',')}`);
});

test('FilterF de FatSquare toma frequency y resonance de sus indices reales', () => {
  // [ParameterDump] area 1, modulo 3 (tipo 92): 60 64 0 64 43 2 0
  const [vcf] = modulesOf(importSample('FatSquare.pch'), 'vcf');
  assert.equal(vcf.params.cutoff, 497.4336, 'frequency (60) del indice 0, no kbt (64)');
  assert.equal(vcf.params.resonance, 0, 'resonance (0) del indice 2');
});

test('el ADSR de AmbiensOrgWAP conserva attack, decay, sustain y release medidos', () => {
  // [ParameterDump] area 1, modulo 3 (tipo 20): 0 0 78 75 74 0 (attack shape, attack, decay, sustain, release, invert)
  const [env] = modulesOf(importSample('AmbiensOrgWAP.pch'), 'adsr');
  assert.equal(env.params.attack, 0.001);
  assert.equal(env.params.decay, 0.2862);
  assert.equal(env.params.sustain, 0.5906);
  assert.equal(env.params.release, 0.2141);
});

test('el ADSR de FME-Bass es percusivo: sustain 0, decay largo y release corto', () => {
  // [ParameterDump] area 1, modulo 12 (tipo 20): 0 4 106 0 50 0
  const [env] = modulesOf(importSample('FME-Bass.pch'), 'adsr');
  assert.equal(env.params.attack, 0.0013);
  assert.equal(env.params.decay, 2.1806);
  assert.equal(env.params.sustain, 0);
  assert.equal(env.params.release, 0.0376);
});

test('el numero de valores de [ParameterDump] coincide con los parametros reales del G1', () => {
  // OscA: modules.xml declara 10 parametros reales (freq display units es class="custom" y no se guarda).
  const parsed = parsePchText(fs.readFileSync(path.join(SAMPLES_DIR, 'FatSquare.pch'), 'utf8'));
  assert.equal(parsed.paramsByKey.get('1:2').length, 10);
  // FilterF area 0, modulo 3 (tipo 92): frequency, kbt, resonance, freq mod 1/2, slope, bypass.
  assert.equal(parsed.paramsByKey.get('0:3').length, 7);
  // ADSR area 0, modulo 4 (tipo 20): attack shape, attack, decay, sustain, release, invert.
  assert.equal(parsed.paramsByKey.get('0:4').length, 6);
});
