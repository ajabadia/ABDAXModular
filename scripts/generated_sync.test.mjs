// Comprobacion previa: los derivados de specs/modules deben estar al dia.
// Uso: node --test scripts/generated_sync.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REPO_ROOT, SPEC_DIR, loadSpecs, buildOutputs } from './generate_registry.mjs';
import { MODULE_ID_TO_ENUM, PARAM_KEY_TO_ID, TEXT_PARAM_KEY_TO_ID } from '../WebUI/src/preview/wasmSync.mjs';
import { GEN_MJS, PACK_DIR, buildPackFiles } from './lib/axoPackFiles.mjs';
import { WRAPPERS } from './sync_ksoloti_lib.mjs';
import { catalogIds, mappingGaps } from './nm_archive_audit.mjs';

const HELP_FILE = 'specs/docs/modules_help.json';
const WASM_FILE = 'WebUI/src/preview/wasmSyncTables.mjs';
const DEFAULT_MAPS = { modules: MODULE_ID_TO_ENUM, params: PARAM_KEY_TO_ID, text: TEXT_PARAM_KEY_TO_ID };

const list = (keys) => (keys.length === 0 ? 'ninguno' : keys.join(', '));
const posix = (file) => file.split(path.sep).join('/');

function parseEnum(text, name) {
  const pattern = new RegExp(`enum class ${name}\\s*:\\s*std::uint(?:8|16)_t\\s*\\{([\\s\\S]*?)\\};`);
  const match = text.match(pattern);
  if (!match) throw new Error(`el ModuleSpecs.gen.h generado no contiene enum class ${name}`);
  const entries = new Map();
  for (const line of match[1].split('\n')) {
    const item = line.trim().match(/^([a-z0-9_]+)\s*=\s*(\d+),?$/);
    if (item) entries.set(item[1], Number(item[2]));
  }
  return entries;
}

function keyDiff(expectedKeys, actualKeys) {
  const expected = new Set(expectedKeys);
  const actual = new Set(actualKeys);
  return {
    missing: [...expected].filter((key) => !actual.has(key)),
    extra: [...actual].filter((key) => !expected.has(key)),
  };
}

function compareMap(label, expected, actual) {
  const keys = keyDiff([...expected.keys()], Object.keys(actual));
  if (keys.missing.length > 0 || keys.extra.length > 0) {
    // Con ids nuevos o retirados el renumerado de enums es esperado: basta con nombrarlos.
    return [`${WASM_FILE} ${label}: faltan ${list(keys.missing)}; sobran ${list(keys.extra)}`];
  }
  const wrong = [...expected].filter(([key, value]) => actual[key] !== value).map(([key]) => key);
  if (wrong.length === 0) return [];
  const rest = wrong.length > 5 ? ` y ${wrong.length - 5} mas` : '';
  return [`${WASM_FILE} ${label}: valor distinto en ${wrong.slice(0, 5).join(', ')}${rest}`];
}

export function generatedProblems({ root = REPO_ROOT, maps = DEFAULT_MAPS } = {}) {
  const specs = loadSpecs(root);
  const problems = [];
  const [cpp, ts] = buildOutputs(specs);
  for (const output of [cpp, ts]) {
    const target = path.join(root, output.file);
    if (!fs.existsSync(target)) problems.push(`${posix(output.file)}: no existe`);
    else if (fs.readFileSync(target, 'utf8') !== output.content) problems.push(`${posix(output.file)}: desfasado`);
  }

  const moduleIds = parseEnum(cpp.content, 'ModuleId');
  const paramIds = parseEnum(cpp.content, 'ParamId');
  paramIds.delete('none');
  const textParamIds = parseEnum(cpp.content, 'TextParamId');
  textParamIds.delete('none');
  problems.push(...compareMap('MODULE_ID_TO_ENUM', moduleIds, maps.modules));
  problems.push(...compareMap('PARAM_KEY_TO_ID', paramIds, maps.params));
  problems.push(...compareMap('TEXT_PARAM_KEY_TO_ID', textParamIds, maps.text ?? {}));

  const helpFile = path.join(root, HELP_FILE);
  if (!fs.existsSync(helpFile)) {
    problems.push(`${HELP_FILE}: no existe`);
  } else {
    const help = JSON.parse(fs.readFileSync(helpFile, 'utf8'));
    const keys = keyDiff(specs.map((spec) => spec.id), Object.keys(help));
    if (keys.missing.length > 0 || keys.extra.length > 0) {
      problems.push(`${HELP_FILE}: faltan fichas ${list(keys.missing)}; sobran fichas ${list(keys.extra)}`);
    }
  }

  const specsById = new Map(specs.map((spec) => [spec.id, spec]));
  let pack = [];
  try {
    pack = buildPackFiles({ specs: specsById });
  } catch (error) {
    problems.push(`pack .axo: ${error.message}`);
  }
  for (const { file, content } of pack) {
    const target = path.join(root, file);
    if (!fs.existsSync(target)) {
      if (path.extname(file) !== '.axo') problems.push(`${posix(file)}: no existe`);
      continue;
    }
    if (fs.readFileSync(target, 'utf8') !== content) problems.push(`${posix(file)}: desfasado`);
  }
  // Dos generadores escriben en el directorio: el pack (PACK_MODULES) y los wrappers de
  // sync_ksoloti_lib (WRAPPERS). Ni .axo de ninguno de los dos sobra, ni falta ninguno.
  const expected = new Set([
    ...pack.filter((entry) => path.dirname(entry.file) === PACK_DIR).map((entry) => path.basename(entry.file, '.axo')),
    ...WRAPPERS.map((wrapper) => wrapper.id),
  ]);
  const packDir = path.join(root, PACK_DIR);
  const onDisk = fs.existsSync(packDir) ? fs.readdirSync(packDir).filter((f) => f.endsWith('.axo')).map((f) => f.slice(0, -4)) : [];
  const orphans = onDisk.filter((id) => !expected.has(id)).sort();
  const missing = [...expected].filter((id) => !onDisk.includes(id)).sort();
  if (orphans.length > 0) problems.push(`${posix(PACK_DIR)}: .axo sin generador: ${list(orphans)} (no sale de PACK_MODULES ni de WRAPPERS; borra el fichero o anadelo al suyo)`);
  if (missing.length > 0) problems.push(`${posix(PACK_DIR)}: .axo esperados y ausentes: ${list(missing)} (regenera con generate_axo_pack.mjs o sync_ksoloti_lib.mjs)`);
  return problems;
}

test('cada moduleId de NM_MODULES existe en specs/modules', () => {
  const gaps = mappingGaps(catalogIds());
  assert.deepEqual(
    gaps,
    [],
    [
      'NM_MODULES (.pch) mapea a modulos que ya no estan en specs/modules:',
      ...gaps.map((gap) => `  ${gap}`),
      '',
      'Repon el moduleId en specs/modules o corrige WebUI/src/io/pchTables.mjs:',
      'si no, los patches con ese typeId cuentan como soportados y no se pueden importar.',
    ].join('\n'),
  );
});

test('los cuatro derivados de specs/modules estan al dia', () => {
  const problems = generatedProblems();
  assert.deepEqual(
    problems,
    [],
    [
      `artefactos derivados desactualizados respecto a specs/modules (${problems.length}):`,
      ...problems.map((problem) => `  ${problem}`),
      '',
      'Regenera los dos .gen con: node scripts/generate_registry.mjs',
      `pon al dia a mano ${WASM_FILE} y ${HELP_FILE},`,
      'y reconstruye el pack Ksoloti con: node scripts/generate_axo_pack.mjs',
    ].join('\n'),
  );
});

test('detecta un catalogo sin regenerar con el nombre de cada fichero', (context) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'abdmod-sync-'));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.cpSync(path.join(REPO_ROOT, SPEC_DIR), path.join(root, SPEC_DIR), { recursive: true });
  fs.mkdirSync(path.join(root, path.dirname(HELP_FILE)), { recursive: true });
  fs.copyFileSync(path.join(REPO_ROOT, HELP_FILE), path.join(root, HELP_FILE));
  fs.cpSync(path.join(REPO_ROOT, PACK_DIR), path.join(root, PACK_DIR), { recursive: true });
  fs.mkdirSync(path.join(root, path.dirname(GEN_MJS)), { recursive: true });
  fs.copyFileSync(path.join(REPO_ROOT, GEN_MJS), path.join(root, GEN_MJS));

  const specs = loadSpecs(root);
  const outputs = buildOutputs(specs);
  for (const output of outputs) {
    const target = path.join(root, output.file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, output.content, 'utf8');
  }
  assert.deepEqual(generatedProblems({ root }), []);

  fs.appendFileSync(path.join(root, outputs[0].file), '// desfase\n');
  const help = JSON.parse(fs.readFileSync(path.join(root, HELP_FILE), 'utf8'));
  delete help[specs[0].id];
  fs.writeFileSync(path.join(root, HELP_FILE), JSON.stringify(help), 'utf8');

  const problems = generatedProblems({ root });
  assert.equal(problems.length, 2, problems.join('\n'));
  assert.match(problems[0], /ModuleSpecs\.gen\.h: desfasado/);
  assert.ok(problems[1].includes(specs[0].id), problems[1]);

  const ghost = { ...MODULE_ID_TO_ENUM, ghost_mod: 999 };
  const stale = generatedProblems({ root, maps: { modules: ghost, params: PARAM_KEY_TO_ID } });
  assert.ok(stale.some((problem) => problem.startsWith(WASM_FILE) && problem.includes('ghost_mod')), stale.join('\n'));

  const packed = path.join(root, SPEC_DIR, 'juno_vcf.module.json');
  const manifest = JSON.parse(fs.readFileSync(packed, 'utf8'));
  manifest.ports[0].label = 'Otro nombre';
  fs.writeFileSync(packed, JSON.stringify(manifest), 'utf8');
  const stalePack = generatedProblems({ root });
  assert.ok(stalePack.some((problem) => problem === 'KsolotiLib/abdsynths/juno_vcf.axo: desfasado'), stalePack.join('\n'));

  fs.writeFileSync(path.join(root, PACK_DIR, 'viejo.axo'), '<objdefs/>\n', 'utf8');
  fs.rmSync(path.join(root, PACK_DIR, 'juno_vcf.axo'));
  const packGaps = generatedProblems({ root });
  assert.ok(packGaps.some((problem) => problem.startsWith('KsolotiLib/abdsynths: .axo sin generador') && problem.includes('viejo')), packGaps.join('\n'));
  assert.ok(packGaps.some((problem) => problem.startsWith('KsolotiLib/abdsynths: .axo esperados y ausentes') && problem.includes('juno_vcf')), packGaps.join('\n'));
  // slew_glide.axo lo escribe sync_ksoloti_lib (WRAPPERS), no el pack: no es un huerfano.
  assert.equal(packGaps.some((problem) => problem.includes('slew_glide')), false, packGaps.join('\n'));
});
