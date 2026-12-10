// Frescura de los dos informes que salen de fuentes externas (fuera del repo).
// Sin las fuentes en este equipo el informe no se puede reproducir, y el test se salta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCE_ROOTS } from './curated_candidates.mjs';
import { DEFAULT_AXO_ROOT, FALLBACK_AXO_ROOT } from './lib/axoloti_catalog.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const run = (script, args) => spawnSync(process.execPath, [path.join(root, 'scripts', script), ...args], { encoding: 'utf8' });

const contribRoots = [SOURCE_ROOTS.axoloti, SOURCE_ROOTS.ksoloti, SOURCE_ROOTS.pd];
const hasContrib = contribRoots.every((dir) => fs.existsSync(dir));

test('docs/contrib-y-puredata-candidatos.md coincide con el escaneo de las fuentes', { skip: !hasContrib && 'sin fuentes de contrib o Pure Data' }, () => {
  const result = run('scan_contrib_and_pd.mjs', ['--check']);
  assert.equal(result.status, 0, result.stderr.trim() || result.stdout.trim());
});

const axoRoot = fs.existsSync(DEFAULT_AXO_ROOT) ? DEFAULT_AXO_ROOT : FALLBACK_AXO_ROOT;

test('docs/axoloti-vs-ksoloti.md coincide con la auditoria del arbol .axo', { skip: !fs.existsSync(axoRoot) && 'sin arbol de objetos .axo' }, () => {
  const result = run('axoloti_vs_ksoloti_diff.mjs', ['--check', `--axo-root=${axoRoot}`]);
  assert.equal(result.status, 0, result.stderr.trim() || result.stdout.trim());
});

test('los scripts de estas auditorias cumplen <200 lineas, LF y sin BOM', () => {
  const files = ['scripts/scan_contrib_and_pd.mjs', 'scripts/axoloti_vs_ksoloti_diff.mjs', 'scripts/external_audit_docs.test.mjs'];
  for (const relative of files) {
    const buffer = fs.readFileSync(path.join(root, relative));
    assert.equal(buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf, false, `${relative}: BOM`);
    const text = buffer.toString('utf8');
    assert.equal(text.includes('\r'), false, `${relative}: CRLF`);
    const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
    assert.ok(lines < 200, `${relative}: ${lines} lineas`);
  }
});
