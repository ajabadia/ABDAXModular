#!/usr/bin/env node
/**
 * CLI de exportacion de un patch .abdmod a .axp (Ksoloti) y/o .pd (Pure Data).
 * Sin rutas de salida solo imprime el resumen: no deja artefactos en el repo.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCatalog, readPatch, resolveExport } from './export/resolveExportGraph.mjs';
import { emitAxp } from './export/emitAxp.mjs';
import { emitPd } from './export/emitPd.mjs';

const USAGE = 'uso: node scripts/export_patch.mjs <ruta.abdmod> [--axp <salida.axp>] [--pd <salida.pd>] [--summary]';
const args = process.argv.slice(2);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const withValue = new Set(['--axp', '--pd']);
const positional = [];
for (let i = 0; i < args.length; i += 1) {
  if (withValue.has(args[i])) i += 1;
  else if (!args[i].startsWith('--')) positional.push(args[i]);
}

const patchPath = positional[0];
if (!patchPath) {
  console.error(USAGE);
  process.exit(2);
}

const valueOf = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : null;
};

const write = (target, content, label) => {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, 'utf8');
  console.log(`${label} escrito: ${path.relative(root, target) || target}`);
};

let patch;
try {
  patch = readPatch(path.resolve(patchPath));
} catch (error) {
  console.error(`no se pudo leer ${patchPath}: ${error.message}`);
  process.exit(1);
}

const graph = resolveExport({ catalog: loadCatalog(path.join(root, 'specs', 'modules')), patch });
const warnings = [...graph.warnings];
const hardware = graph.modules.filter((mod) => mod.exportStatus !== 'desktop_only');
const axpPath = valueOf('--axp');
const pdPath = valueOf('--pd');

if (axpPath) write(path.resolve(axpPath), emitAxp(graph, warnings), 'AXP');
if (pdPath) write(path.resolve(pdPath), emitPd(graph, warnings), 'PD');

if (args.includes('--summary') || (!axpPath && !pdPath)) {
  console.log(`patch    : ${patchPath}`);
  console.log(`status   : ${graph.status}`);
  console.log(`modulos  : ${hardware.length} hardware / ${graph.modules.length - hardware.length} desktop_only`);
  console.log(`cables   : ${graph.cables.length}`);
  console.log(`avisos   : ${warnings.length}`);
  for (const warning of warnings) console.log(`  - ${warning}`);
}
