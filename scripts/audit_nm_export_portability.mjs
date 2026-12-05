#!/usr/bin/env node
// Audita cuanto de portable es un banco .abdmodbank de Nord Modular G1: exporta cada preset a
// .axp (perfil stock y abd_custom) y a .pd, cuenta los que salen limpios, valida los .axp con
// parseAxpXml y rankea los bloques desktop_only que mas parches bloquean.
// Uso: node scripts/audit_nm_export_portability.mjs [--bank <ruta>]... [--out <ruta>] [--specs <dir>]
// Solo lectura sobre los bancos y WebUI/src/io.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBank } from '../WebUI/src/io/bankFormat.mjs';
import { exportPatchText } from '../WebUI/src/io/patchSerializer.mjs';
import { parseAxpXml } from '../WebUI/src/io/axpImporter.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RESOURCES = path.resolve(ROOT, '..', '_RESOURCES', 'nord modular');
export const DEFAULTS = Object.freeze({
  banks: [path.join(RESOURCES, 'nm_factory_clean.abdmodbank'), path.join(RESOURCES, 'nm_archive_clean_100.abdmodbank')],
  out: path.join(ROOT, 'docs', 'nord-modular-portabilidad-axp.md'),
  specs: path.join(ROOT, 'specs', 'modules'),
});
const posix = (file) => String(file).split(path.sep).join('/');
const pct = (part, total) => (total ? ((part / total) * 100).toFixed(1) : '0.0') + ' %';

/** Catalogo de specs/modules indexado por id (misma forma que usa la UI). */
export function loadCatalog(specsDir = DEFAULTS.specs) {
  const catalog = new Map();
  for (const file of fs.readdirSync(specsDir).filter((f) => f.endsWith('.module.json'))) {
    const spec = JSON.parse(fs.readFileSync(path.join(specsDir, file), 'utf8'));
    if (spec?.id) catalog.set(spec.id, spec);
  }
  return catalog;
}

const axpClean = (result) => !result.blocked && result.omitted.length === 0;
const pdClean = (result) => !result.blocked && typeof result.text === 'string' && result.text.length > 0;

/** Audita una lista de bancos. Devuelve cifras por banco, totales y ranking de bloqueantes. */
export function auditBanks({ files = DEFAULTS.banks, catalog = loadCatalog(), now = new Date() } = {}) {
  const banks = [];
  const blockers = new Map();
  const totals = { presets: 0, stockClean: 0, customClean: 0, pdClean: 0, stockBlocked: 0, customBlocked: 0, pdBlocked: 0, axpChecked: 0, axpFailures: 0 };
  for (const file of files) {
    const bank = parseBank(fs.readFileSync(file, 'utf8'));
    const row = {
      file: posix(file), name: bank.metadata?.name ?? path.basename(file), total: bank.patches.length,
      stockClean: 0, customClean: 0, pdClean: 0, stockBlocked: 0, customBlocked: 0, pdBlocked: 0,
      axpChecked: 0, axpFailures: 0, errors: [],
    };
    for (const entry of bank.patches) {
      let stock;
      let custom;
      let pd;
      try {
        stock = exportPatchText({ patch: entry.patch, catalog, format: 'axp', axpProfile: 'stock' });
        custom = exportPatchText({ patch: entry.patch, catalog, format: 'axp', axpProfile: 'abd_custom' });
        pd = exportPatchText({ patch: entry.patch, catalog, format: 'pd' });
      } catch (error) {
        row.errors.push(`${entry.name}: ${error.message}`);
        continue;
      }
      if (stock.blocked) row.stockBlocked += 1;
      else if (axpClean(stock)) row.stockClean += 1;
      if (custom.blocked) row.customBlocked += 1;
      else if (axpClean(custom)) row.customClean += 1;
      if (pd.blocked) row.pdBlocked += 1;
      else if (pdClean(pd)) row.pdClean += 1;
      for (const out of stock.omitted) {
        const hit = blockers.get(out.moduleId) ?? { moduleId: out.moduleId, presets: 0, customPresets: 0 };
        hit.presets += 1;
        blockers.set(out.moduleId, hit);
      }
      for (const out of custom.omitted) {
        const hit = blockers.get(out.moduleId) ?? { moduleId: out.moduleId, presets: 0, customPresets: 0 };
        hit.customPresets += 1;
        blockers.set(out.moduleId, hit);
      }
      // Todo .axp emitido tiene que releerse: objetos y redes reales, sin XML roto.
      for (const result of [stock, custom]) {
        if (result.blocked || !result.text) continue;
        row.axpChecked += 1;
        try {
          const parsed = parseAxpXml(result.text);
          if (parsed.objects.length === 0) row.axpFailures += 1;
        } catch {
          row.axpFailures += 1;
        }
      }
    }
    for (const key of ['stockClean', 'customClean', 'pdClean', 'stockBlocked', 'customBlocked', 'pdBlocked', 'axpChecked', 'axpFailures']) totals[key] += row[key];
    totals.presets += row.total;
    banks.push(row);
  }
  const ranking = [...blockers.values()].sort((a, b) => b.presets - a.presets || b.customPresets - a.customPresets
    || a.moduleId.localeCompare(b.moduleId));
  return { generatedAt: now.toISOString(), banks, totals, ranking };
}

/** Informe en markdown con las cifras reales y el ranking de bloques que mas bloquean. */
export function buildReport(result) {
  const { banks, totals, ranking } = result;
  const lines = ['# Portabilidad de los bancos Nord Modular G1 (.axp / .pd)', '',
    `Generado por \`scripts/audit_nm_export_portability.mjs\` el ${result.generatedAt.slice(0, 10)}.`,
    'Cada preset se exporta en memoria con `exportPatchText`; no se escribe ningun fichero de audio ni de patch.', '',
    '## Cifras por banco', '',
    'Un preset cuenta como limpio cuando la exportacion no queda bloqueada y no pierde ningun modulo.',
    '', '| Banco | Presets | .axp stock | .axp abd_custom | .pd | Bloqueados stock | .axp releidos |', '|---|---:|---:|---:|---:|---:|---:|'];
  for (const row of banks) {
    lines.push(`| ${row.name} | ${row.total} | ${row.stockClean} (${pct(row.stockClean, row.total)}) | ${row.customClean} (${pct(row.customClean, row.total)}) | ${row.pdClean} (${pct(row.pdClean, row.total)}) | ${row.stockBlocked} | ${row.axpChecked} OK / ${row.axpFailures} fallos |`);
  }
  lines.push('', '## Totales', '',
    `- Presets auditados: **${totals.presets}**`,
    `- Limpios a .axp stock: **${totals.stockClean}** (${pct(totals.stockClean, totals.presets)}) · a .axp abd_custom: **${totals.customClean}** (${pct(totals.customClean, totals.presets)})`,
    `- Limpios a .pd: **${totals.pdClean}** (${pct(totals.pdClean, totals.presets)})`,
    `- Bloqueados sin ningun modulo portable: stock **${totals.stockBlocked}** · abd_custom **${totals.customBlocked}**`,
    `- .axp releidos con parseAxpXml: **${totals.axpChecked}** · fallos **${totals.axpFailures}**`, '',
    '## Bloques que bloquean la portabilidad al hardware Ksoloti', '',
    'Ranking por numero de presets que pierden ese bloque en el perfil stock (entre parentesis, los que ademas lo pierden con el Pack ABD Custom).',
    '', '| # | Modulo | Presets afectados | Con abd_custom |', '|---:|---|---:|---:|');
  ranking.slice(0, 25).forEach((row, index) => {
    lines.push(`| ${index + 1} | ${row.moduleId} | ${row.presets} (${pct(row.presets, totals.presets)}) | ${row.customPresets} |`);
  });
  const errors = banks.flatMap((row) => row.errors.map((message) => `${row.name}: ${message}`));
  if (errors.length) lines.push('', '## Errores de exportacion', '', ...errors.map((message) => `- ${message}`));
  return `${lines.join('\n')}\n`;
}

const USAGE = 'uso: node scripts/audit_nm_export_portability.mjs [--bank <ruta>]... [--out <ruta>] [--specs <dir>]';

export function run(argv = process.argv.slice(2)) {
  const options = { banks: [], out: DEFAULTS.out, specs: DEFAULTS.specs };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--help' || flag === '-h') { console.log(USAGE); return 0; }
    if (!['--bank', '--out', '--specs'].includes(flag)) { console.error(`argumento no reconocido: ${flag}\n${USAGE}`); return 2; }
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) { console.error(`falta el valor de ${flag}`); return 2; }
    if (flag === '--bank') options.banks.push(path.resolve(value));
    else options[flag.slice(2)] = path.resolve(value);
    i += 1;
  }
  const files = options.banks.length ? options.banks : DEFAULTS.banks;
  const missing = files.filter((file) => !fs.existsSync(file));
  if (missing.length) { console.error(`no existe el banco: ${missing.join(', ')}`); return 1; }
  const result = auditBanks({ files, catalog: loadCatalog(options.specs) });
  fs.mkdirSync(path.dirname(options.out), { recursive: true });
  fs.writeFileSync(options.out, buildReport(result), 'utf8');
  const t = result.totals;
  console.log(`bancos: ${files.length} · presets: ${t.presets}`);
  console.log(`axp stock: ${t.stockClean}/${t.presets} limpios · abd_custom: ${t.customClean}/${t.presets} · pd: ${t.pdClean}/${t.presets}`);
  console.log(`axp releidos: ${t.axpChecked} (${t.axpFailures} fallos) · bloqueantes: ${result.ranking.length}`);
  console.log(`informe: ${posix(options.out)}`);
  return result.ranking.length || t.presets ? 0 : 1;
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) process.exitCode = run();
