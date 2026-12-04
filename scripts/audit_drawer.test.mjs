import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAuditDiagnostics, buildAuditTabs } from '../WebUI/src/audit/auditSnapshot.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const specsDir = path.join(root, 'specs', 'modules');
const specsById = new Map(
  fs.readdirSync(specsDir)
    .filter((n) => n.endsWith('.module.json'))
    .map((n) => JSON.parse(fs.readFileSync(path.join(specsDir, n), 'utf8')))
    .map((s) => [s.id, s]),
);
const fixture = JSON.parse(fs.readFileSync(path.join(root, 'specs', 'fixtures', 'classic_mono_bass.abdmod'), 'utf8'));

test('buildAuditTabs genera 5 pestanas coherentes (.abdmod, .module.json, .axp, .pd, diag)', () => {
  const { tabs, diag, chosenSpecId } = buildAuditTabs({ patch: fixture, specsById, specId: 'vcf' });
  assert.equal(chosenSpecId, 'vcf');
  assert.equal(diag.valid, true);
  assert.deepEqual(diag.errors, []);
  assert.equal(diag.axpBlocked, false);
  assert.ok(tabs.get('patch').text.includes('"classic_mono_bass"') || tabs.get('patch').text.includes('Classic Mono Bass'));
  assert.equal(tabs.get('patch').readOnly, false);
  assert.ok(tabs.get('spec').text.includes('"id": "vcf"'));
  assert.ok(tabs.get('axp').text.includes('<patch-1.0'));
  assert.ok(tabs.get('pd').text.includes('#N canvas'));
  assert.ok(tabs.get('diag').text.includes('"valid": true'));
});

test('buildAuditDiagnostics detecta modulos desktop_only sin romper exportacion', () => {
  const patched = structuredClone(fixture);
  patched.rack.modules.push({ instanceId: 'clk_1', moduleId: 'clock_sync', params: {} });
  const diag = buildAuditDiagnostics({ patch: patched, specsById });
  assert.equal(diag.valid, true);
  assert.equal(diag.axpBlocked, true);
  assert.ok(diag.warnings.length > 0);
});

test('ficheros de audit cumplen <200 lineas, LF, sin BOM, 0 emojis, 0 hex y 0 __JUCE__', () => {
  for (const rel of [
    'WebUI/src/audit/auditSnapshot.mjs',
    'WebUI/src/audit/monacoAuditDrawer.mjs',
    'WebUI/src/audit/auditDrawer.css',
  ]) {
    const buf = fs.readFileSync(path.join(root, rel));
    assert.equal(buf[0] === 0xef, false, rel);
    const text = buf.toString('utf8');
    assert.equal(text.includes('\r'), false, rel);
    const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
    assert.ok(lines < 200, `${rel}: ${lines}`);
    assert.equal(/[\u{1F000}-\u{1FAFF}]/u.test(text), false, rel);
    assert.equal(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/u.test(text), false, rel);
    assert.equal(text.includes('__JUCE__'), false, rel);
  }
});
