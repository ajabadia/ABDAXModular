// Valida el auditor de cobertura del catalogo.
// Uso: node --test scripts/audit_catalog_coverage.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { auditCatalog, formatMarkdown, formatReport, DEFAULT_PATHS, HELP_FILES, HELP_FIELDS, LANGS } from './audit_catalog_coverage.mjs';

const audit = auditCatalog();

test('el catalogo activo tiene 234 modulos con parametros', () => {
  assert.equal(audit.total, 234);
  assert.ok(audit.totalParams > 0);
  assert.equal(audit.modules.length, 234);
  assert.equal(new Set(audit.modules.map((module) => module.id)).size, 234);
});

test('ModuleSpecs.gen.h cubre el 100% de modulos y ParamId', () => {
  assert.deepEqual(audit.missing.moduleSpecs.modules, []);
  assert.deepEqual(audit.missing.moduleSpecs.params, []);
  assert.equal(audit.coverage.moduleSpecs.params, audit.totalParams);
  assert.equal(audit.coverage.moduleSpecs.modules, 234);
});

test('wasmSync.mjs cubre el 100% de MODULE_ID_TO_ENUM y PARAM_KEY_TO_ID', () => {
  assert.deepEqual(audit.missing.wasmSync.modules, []);
  assert.deepEqual(audit.missing.wasmSync.params, []);
  assert.equal(audit.coverage.wasmSync.params, audit.totalParams);
  assert.equal(audit.coverage.wasmSync.modules, 234);
});

test('las fichas ES/EN cubren los 234 modulos con sus cuatro campos', () => {
  assert.deepEqual(audit.missing.help, []);
  assert.equal(audit.coverage.help.modules, 234);
  for (const module of audit.modules) {
    assert.ok(module.help.file, `${module.id}: ficha ausente`);
    assert.deepEqual(module.help.missingLangs, [], `${module.id}: faltan textos en ${module.help.missingLangs}`);
    assert.ok(HELP_FILES.includes(module.help.file), `${module.id}: ficha fuera de ${HELP_FILES.join(', ')}`);
  }
});

test('las fichas tienen las claves y los idiomas esperados', () => {
  for (const file of HELP_FILES) {
    const full = path.join(DEFAULT_PATHS.docsDir, file);
    const help = JSON.parse(fs.readFileSync(full, 'utf8'));
    for (const [id, entry] of Object.entries(help)) {
      for (const field of HELP_FIELDS) {
        for (const lang of LANGS) {
          const value = entry[field]?.[lang];
          const filled = Array.isArray(value) ? value.length > 0 : typeof value === 'string' && value.trim().length > 0;
          assert.ok(filled, `${file}:${id}.${field}.${lang} vacio`);
        }
      }
    }
  }
});

test('las miniaturas se reportan por modulo y cuadran con el recuento', () => {
  assert.equal(audit.missing.thumbs.length, audit.total - audit.coverage.thumbs.modules);
  assert.equal(audit.coverage.thumbs.total, 234);
  for (const id of audit.missing.thumbs) {
    assert.equal(fs.existsSync(path.join(DEFAULT_PATHS.thumbsDir, `${id}.webp`)), false, `${id}: el webp si existe`);
  }
  for (const module of audit.modules) {
    assert.equal(module.thumb, !audit.missing.thumbs.includes(module.id), `${module.id}: marca de miniatura incoherente`);
  }
});

test('detecta huecos reales en un catalogo sintetico', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abd-audit-'));
  const modulesDir = path.join(dir, 'modules');
  const docsDir = path.join(dir, 'docs');
  const thumbsDir = path.join(dir, 'thumbs');
  fs.mkdirSync(modulesDir);
  fs.mkdirSync(docsDir);
  fs.mkdirSync(thumbsDir);
  const spec = {
    id: 'fake_mod',
    metadata: { name: 'Fake', family: 'utility', rack: { hp: 4 } },
    params: { gain: { label: 'Gain' }, mode: { label: 'Mode' } },
  };
  fs.writeFileSync(path.join(modulesDir, 'fake_mod.module.json'), JSON.stringify(spec));
  const headerFile = path.join(dir, 'ModuleSpecs.gen.h');
  fs.writeFileSync(headerFile, [
    'enum class ModuleId : std::uint8_t',
    '{',
    '    fake_mod = 0,',
    '};',
    'enum class ParamId : std::uint16_t',
    '{',
    '    none = 0,',
    '    fake_mod_gain = 1,',
    '};',
  ].join('\n'));
  const wasmSyncFile = path.join(dir, 'wasmSync.mjs');
  fs.writeFileSync(wasmSyncFile, [
    'export const MODULE_ID_TO_ENUM = Object.freeze({ fake_mod: 0 });',
    'export const PARAM_KEY_TO_ID = Object.freeze({ fake_mod_gain: 1 });',
  ].join('\n'));
  fs.writeFileSync(path.join(docsDir, HELP_FILES[0]), JSON.stringify({
    fake_mod: { summary: { es: 'ok' }, signalFlow: { es: 'ok' }, tips: { es: ['ok'] }, ksolotiNote: { es: 'ok' } },
  }));
  const result = auditCatalog({ modulesDir, headerFile, wasmSyncFile, docsDir, thumbsDir });
  assert.equal(result.total, 1);
  assert.deepEqual(result.missing.moduleSpecs.params, ['fake_mod_mode']);
  assert.deepEqual(result.missing.wasmSync.params, ['fake_mod_mode']);
  assert.deepEqual(result.missing.help, ['fake_mod'], 'faltan los textos en ingles');
  assert.deepEqual(result.missing.thumbs, ['fake_mod']);
  assert.equal(result.ok, false);
  assert.match(formatReport(result), /faltan en miniaturas webp \(1\): fake_mod/);
  assert.match(formatMarkdown(result), /\| `fake_mod` \| utility \| 2 \| falta \|/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('docs/catalog-coverage-report.md coincide con el informe generado', () => {
  const file = DEFAULT_PATHS.reportFile;
  assert.equal(fs.existsSync(file), true, 'falta docs/catalog-coverage-report.md');
  const current = fs.readFileSync(file, 'utf8');
  assert.equal(current.includes('\r'), false, 'el informe tiene CR');
  assert.equal(current, formatMarkdown(audit), 'informe desactualizado: ejecuta node scripts/audit_catalog_coverage.mjs');
});

test('el script es LF puro, sin BOM y por debajo de 200 lineas', () => {
  const file = path.join(DEFAULT_PATHS.modulesDir, '..', '..', 'scripts', 'audit_catalog_coverage.mjs');
  const buf = fs.readFileSync(file);
  assert.equal(buf[0] === 0xef, false, 'contiene BOM');
  const text = buf.toString('utf8');
  assert.equal(text.includes('\r'), false, 'contiene CR');
  const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
  assert.ok(lines < 200, `lineas: ${lines}`);
  const imports = [...text.matchAll(/^import .* from '([^']+)';$/gm)].map((match) => match[1]);
  assert.ok(imports.length > 0);
  for (const specifier of imports) {
    assert.ok(specifier === 'node:fs' || specifier === 'node:path' || specifier === 'node:url', `import no permitido: ${specifier}`);
  }
});
