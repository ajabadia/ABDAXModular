import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBank, parseBank, serializeBank } from '../WebUI/src/io/bankFormat.mjs';
import { auditBanks, buildReport, loadCatalog, run } from './audit_nm_export_portability.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const catalog = loadCatalog();
const fixture = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'specs', 'fixtures', `${name}.abdmod`), 'utf8'));

/** Banco temporal: un preset portable y el mismo con un bloque desktop_only (chorus) encima. */
function miniBank(dir) {
  const portable = fixture('classic_mono_bass');
  portable.metadata = { ...portable.metadata, name: 'Portable Demo' };
  const blocker = fixture('classic_mono_bass');
  blocker.metadata = { ...blocker.metadata, name: 'Blocker Demo' };
  blocker.rack.modules.push({ instanceId: 'chorus_1', moduleId: 'chorus', params: {} });
  const bank = createBank({
    name: 'Mini Portability Bank', author: 'ABD', description: 'fixture de test', catalog,
    patches: [{ patch: portable, category: 'Synth' }, { patch: blocker, category: 'FX' }],
  });
  const file = path.join(dir, 'mini.abdmodbank');
  fs.writeFileSync(file, serializeBank(bank), 'utf8');
  return file;
}

test('auditBanks cuenta limpios, bloqueados y rankea el bloque desktop_only', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abdmod-portability-'));
  try {
    const file = miniBank(dir);
    assert.equal(parseBank(fs.readFileSync(file, 'utf8')).patches.length, 2, 'el banco temporal tiene 2 presets');
    const result = auditBanks({ files: [file], catalog });

    assert.equal(result.banks.length, 1);
    const row = result.banks[0];
    assert.equal(row.total, 2);
    assert.equal(row.stockClean, 1, 'solo el preset sin desktop_only sale limpio a .axp stock');
    assert.equal(row.customClean, 1, 'chorus no esta en el Pack ABD Custom');
    assert.equal(row.pdClean, 2, 'Pure Data exporta ambos');
    assert.equal(row.stockBlocked, 0, 'ninguno se queda sin modulos portables');
    assert.equal(row.axpChecked, 4, 'dos perfiles por preset');
    assert.equal(row.axpFailures, 0, 'los .axp emitidos se releen con parseAxpXml');
    assert.deepEqual(row.errors, []);

    assert.equal(result.totals.presets, 2);
    assert.equal(result.ranking[0].moduleId, 'chorus', 'el bloqueante es el modulo desktop_only');
    assert.equal(result.ranking[0].presets, 1);
    assert.equal(result.ranking[0].customPresets, 1);

    const report = buildReport(result);
    assert.match(report, /Mini Portability Bank/);
    assert.match(report, /chorus/);
    assert.match(report, /2 \| 1 \(50\.0 %\) \| 1 \(50\.0 %\) \| 2 \(100\.0 %\)/, 'fila de cifras por banco');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.equal(fs.existsSync(dir), false, 'el temporal se limpia');
});

test('run escribe el informe y devuelve 0 con un banco explicito', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abdmod-portability-run-'));
  const out = path.join(dir, 'informe.md');
  try {
    const file = miniBank(dir);
    assert.equal(run(['--bank', file, '--out', out]), 0);
    const text = fs.readFileSync(out, 'utf8');
    assert.match(text, /Portabilidad de los bancos Nord Modular G1/);
    assert.match(text, /Bloques que bloquean la portabilidad/);
    assert.match(text, /\| chorus \| 1 \(50\.0 %\) \| 1 \|/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('run devuelve 1 cuando el banco no existe', () => {
  const out = path.join(os.tmpdir(), 'no-deberia-escribirse-portability.md');
  assert.equal(run(['--bank', path.join(ROOT, 'no-existe.abdmodbank'), '--out', out]), 1);
  assert.equal(fs.existsSync(out), false);
});
