// Auditoria de cobertura del catalogo de modulos.
// Uso: node scripts/audit_catalog_coverage.mjs
// Cruza specs/modules/*.module.json con ModuleSpecs.gen.h, wasmSyncTables.mjs, las fichas ES/EN y las miniaturas WebP.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const DEFAULT_PATHS = {
  modulesDir: path.join(ROOT, 'specs', 'modules'),
  headerFile: path.join(ROOT, 'Source', 'Generated', 'ModuleSpecs.gen.h'),
  wasmSyncFile: path.join(ROOT, 'WebUI', 'src', 'preview', 'wasmSyncTables.mjs'),
  docsDir: path.join(ROOT, 'specs', 'docs'),
  thumbsDir: path.join(ROOT, '..', 'ABDShared', 'Assets', 'modules'),
  reportFile: path.join(ROOT, 'docs', 'catalog-coverage-report.md'),
};

export const HELP_FILES = ['modules_help.json', 'wave3_5_6_help.json', 'wave4_7_help.json', 'ported_help.json'];
export const HELP_FIELDS = ['summary', 'signalFlow', 'tips', 'ksolotiNote'];
export const LANGS = ['es', 'en'];

const readText = (file) => fs.readFileSync(file, 'utf8');
const readJson = (file) => JSON.parse(readText(file));

function enumEntries(headerText, enumName) {
  const start = headerText.indexOf(`enum class ${enumName}`);
  if (start === -1) return new Set();
  const block = headerText.slice(start, headerText.indexOf('};', start));
  return new Set([...block.matchAll(/^\s*([a-z0-9_]+)\s*=/gm)].map((match) => match[1]));
}

function objectKeys(source, constName) {
  const start = source.indexOf(`export const ${constName}`);
  if (start === -1) return new Set();
  const block = source.slice(start, source.indexOf('});', start));
  return new Set([...block.matchAll(/([a-z][a-z0-9_]*)\s*:\s*\d+/g)].map((match) => match[1]));
}

function loadHelp(docsDir) {
  const byModule = new Map();
  for (const file of HELP_FILES) {
    const full = path.join(docsDir, file);
    if (!fs.existsSync(full)) continue;
    for (const [id, entry] of Object.entries(readJson(full))) byModule.set(id, { file, entry });
  }
  return byModule;
}

function missingHelpLangs(entry) {
  if (!entry) return [...LANGS];
  return LANGS.filter((lang) => {
    if (HELP_FIELDS.some((field) => {
      const value = entry[field]?.[lang];
      if (Array.isArray(value)) return value.length === 0;
      return typeof value !== 'string' || value.trim().length === 0;
    })) return true;
    return false;
  });
}

export function auditCatalog(options = {}) {
  const paths = { ...DEFAULT_PATHS, ...options };
  const specs = fs.readdirSync(paths.modulesDir)
    .filter((name) => name.endsWith('.module.json'))
    .sort()
    .map((name) => readJson(path.join(paths.modulesDir, name)));

  const headerText = readText(paths.headerFile);
  const moduleEnums = enumEntries(headerText, 'ModuleId');
  const paramEnums = enumEntries(headerText, 'ParamId');
  const wasmSource = readText(paths.wasmSyncFile);
  const wasmModules = objectKeys(wasmSource, 'MODULE_ID_TO_ENUM');
  const wasmParams = objectKeys(wasmSource, 'PARAM_KEY_TO_ID');
  const help = loadHelp(paths.docsDir);
  const thumbs = new Set(fs.existsSync(paths.thumbsDir) ? fs.readdirSync(paths.thumbsDir) : []);

  const modules = specs.map((spec) => {
    // Los parametros de texto viven en TextParamId/kTextParams: aqui solo cuentan los numericos.
    const params = Object.keys(spec.params ?? {}).filter((name) => spec.params[name]?.type !== 'text');
    const keys = params.map((param) => `${spec.id}_${param}`);
    const ficha = help.get(spec.id);
    return {
      id: spec.id,
      family: spec.metadata?.family ?? '',
      params: params.length,
      thumb: thumbs.has(`${spec.id}.webp`),
      help: { file: ficha?.file ?? '', missingLangs: missingHelpLangs(ficha?.entry) },
      moduleSpecs: { module: moduleEnums.has(spec.id), params: keys.filter((key) => !paramEnums.has(key)) },
      wasmSync: { module: wasmModules.has(spec.id), params: keys.filter((key) => !wasmParams.has(key)) },
    };
  });

  const textParams = specs.flatMap((spec) => Object.keys(spec.params ?? {})
    .filter((name) => spec.params[name]?.type === 'text').map((name) => `${spec.id}.${name}`));
  const total = modules.length; const totalParams = modules.reduce((sum, module) => sum + module.params, 0);
  const missing = {
    moduleSpecs: {
      modules: modules.filter((module) => !module.moduleSpecs.module).map((module) => module.id),
      params: modules.flatMap((module) => module.moduleSpecs.params),
    },
    wasmSync: {
      modules: modules.filter((module) => !module.wasmSync.module).map((module) => module.id),
      params: modules.flatMap((module) => module.wasmSync.params),
    },
    help: modules.filter((module) => module.help.missingLangs.length > 0).map((module) => module.id),
    thumbs: modules.filter((module) => !module.thumb).map((module) => module.id),
  };
  const coverage = {
    moduleSpecs: {
      modules: total - missing.moduleSpecs.modules.length,
      params: totalParams - missing.moduleSpecs.params.length,
      total,
      totalParams,
    },
    wasmSync: {
      modules: total - missing.wasmSync.modules.length,
      params: totalParams - missing.wasmSync.params.length,
      total,
      totalParams,
    },
    help: { modules: total - missing.help.length, total },
    thumbs: { modules: total - missing.thumbs.length, total },
  };
  const ok = coverage.moduleSpecs.modules === total
    && coverage.moduleSpecs.params === totalParams
    && coverage.wasmSync.modules === total
    && coverage.wasmSync.params === totalParams
    && coverage.help.modules === total;

  return { ok, total, totalParams, textParams, modules, missing, coverage };
}

// Informe markdown versionado en docs/catalog-coverage-report.md.
export function formatMarkdown(audit) {
  const mark = (covered) => (covered ? 'ok' : 'falta'); const c = audit.coverage; const text = audit.textParams;
  const summary = [
    `| ModuleSpecs.gen.h (modulos) | ${c.moduleSpecs.modules}/${audit.total} | ${mark(audit.missing.moduleSpecs.modules.length === 0)} |`,
    `| ModuleSpecs.gen.h (ParamId) | ${c.moduleSpecs.params}/${audit.totalParams} | ${mark(audit.missing.moduleSpecs.params.length === 0)} |`,
    `| wasmSync.mjs (MODULE_ID_TO_ENUM) | ${c.wasmSync.modules}/${audit.total} | ${mark(audit.missing.wasmSync.modules.length === 0)} |`,
    `| wasmSync.mjs (PARAM_KEY_TO_ID) | ${c.wasmSync.params}/${audit.totalParams} | ${mark(audit.missing.wasmSync.params.length === 0)} |`,
    `| Fichas tecnicas ES/EN | ${c.help.modules}/${audit.total} | ${mark(audit.missing.help.length === 0)} |`,
    `| Miniaturas WebP | ${c.thumbs.modules}/${audit.total} | ${mark(audit.missing.thumbs.length === 0)} |`,
  ];
  const rows = audit.modules.map((m) => `| \`${m.id}\` | ${m.family} | ${m.params} | ${mark(m.moduleSpecs.module && m.moduleSpecs.params.length === 0)} | ${mark(m.wasmSync.module && m.wasmSync.params.length === 0)} | ${mark(m.help.missingLangs.length === 0)} | ${mark(m.thumb)} |`); const plural = (n, one, many) => (n > 1 ? many : one);
  return [
    '# Cobertura del catalogo de modulos', '', 'Generado con `node scripts/audit_catalog_coverage.mjs` sobre `specs/modules/*.module.json`.', 'Fuentes cruzadas: `Source/Generated/ModuleSpecs.gen.h`, `WebUI/src/preview/wasmSyncTables.mjs`,',
    '`specs/docs/{modules,wave3_5_6,wave4_7,ported}_help.json` y `../ABDShared/Assets/modules/<id>.webp`.', '', '## Resumen', '', '| Categoria | Cobertura | Estado |',
    '| --- | --- | --- |',
    ...summary, '',
    `Catalogo: ${audit.total} modulos, ${audit.totalParams} parametros numericos${text.length ? ` y ${text.length} parametro${plural(text.length, '', 's')} de texto` : ''}`,
    ...(text.length ? [`(${text.map((t) => `\`${t}\``).join(', ')}, que vive${plural(text.length, '', 'n')} en \`TextParamId\`/\`kTextParams\` y no cuenta${plural(text.length, '', 'n')} como \`ParamId\`).`] : []), '',
    audit.ok ? 'Codigo, fichas y miniaturas al 100%.' : 'Codigo, fichas o miniaturas con huecos.', '',
    '## Estado por modulo', '', '| Modulo | Familia | Params | ModuleSpecs.gen.h | wasmSync.mjs | Ficha ES/EN | WebP |',
    '| --- | --- | --- | --- | --- | --- | --- |', ...rows, '', '## Uso', '', '```',
    'node scripts/audit_catalog_coverage.mjs', 'node --test scripts/audit_catalog_coverage.test.mjs', '```',
  ].join('\n') + '\n';
}

export function formatReport(audit) {
  const lines = [`Catalogo: ${audit.total} modulos, ${audit.totalParams} parametros`];
  lines.push(`  ModuleSpecs.gen.h: ${audit.coverage.moduleSpecs.modules}/${audit.total} modulos, `
    + `${audit.coverage.moduleSpecs.params}/${audit.totalParams} parametros`);
  lines.push(`  wasmSync.mjs: ${audit.coverage.wasmSync.modules}/${audit.total} modulos, `
    + `${audit.coverage.wasmSync.params}/${audit.totalParams} parametros`);
  lines.push(`  fichas ES/EN: ${audit.coverage.help.modules}/${audit.total}`);
  lines.push(`  miniaturas webp: ${audit.coverage.thumbs.modules}/${audit.total}`);
  const groups = [
    ['ModuleSpecs.gen.h (modulos)', audit.missing.moduleSpecs.modules],
    ['ModuleSpecs.gen.h (parametros)', audit.missing.moduleSpecs.params],
    ['wasmSync.mjs (modulos)', audit.missing.wasmSync.modules],
    ['wasmSync.mjs (parametros)', audit.missing.wasmSync.params],
    ['fichas ES/EN', audit.missing.help],
    ['miniaturas webp', audit.missing.thumbs],
  ];
  for (const [label, list] of groups) {
    if (list.length > 0) lines.push(`faltan en ${label} (${list.length}): ${list.join(', ')}`);
  }
  lines.push(audit.ok ? 'cobertura de codigo y fichas: ok' : 'cobertura de codigo y fichas: incompleta');
  return lines.join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const audit = auditCatalog();
  const markdown = formatMarkdown(audit);
  const reportFile = DEFAULT_PATHS.reportFile;
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(reportFile) || readText(reportFile) !== markdown) {
      console.error('docs/catalog-coverage-report.md esta desactualizado: ejecuta node scripts/audit_catalog_coverage.mjs');
      process.exit(1);
    }
    console.log('informe de cobertura al dia');
  } else {
    fs.writeFileSync(reportFile, markdown, 'utf8');
    console.log(formatReport(audit));
  }
  process.exit(audit.ok ? 0 : 1);
}
