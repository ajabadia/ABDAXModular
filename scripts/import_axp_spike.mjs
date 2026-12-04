// Spike de importador .axp -> .abdmod (schemaVersion 1).
// Lee XML de patch Ksoloti/Axoloti, mapea objetos a modulos del catalogo
// specs/modules/*.module.json y produce un manifiesto de patch .abdmod con
// modulos reconocidos, cables mapeados y lista unsupportedObjects.
// El parser XML y parseAxp viven en scripts/import_axp_helpers.mjs.
//
// Solo node:* (fs, path, writeFileSync).

import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  parseAxp,
  KERNEL_MAP,
  resolveModuleId,
} from './import_axp_helpers.mjs';

const MODULE_ID_PATTERN = /^[a-z][a-z0-9_]*$/;

function buildModuleIndex(modulesDir) {
  const idx = new Map();
  for (const entry of readdirSync(modulesDir)) {
    const p = join(modulesDir, entry);
    if (!existsSync(p)) continue;
    const spec = JSON.parse(readFileSync(p, 'utf-8'));
    if (typeof spec.id === 'string' && MODULE_ID_PATTERN.test(spec.id)) {
      idx.set(spec.id, spec);
    }
  }
  return idx;
}

function toAbdmod(patch, outPath) {
  const obj = {
    schemaVersion: '1.0',
    metadata: {
      name: 'importspike-' + patch.modules.map(m => m.name).join('_'),
      family: 'io',
      version: '0.1.0',
      description: 'generado por import_axp_spike.mjs desde .axp',
    },
    modules: patch.modules.map(m => ({
      name: m.name,
      id: m.moduleId,
      pos: m.pos,
      params: Object.fromEntries(m.params.map(p => [p.name, { value: p.value }])),
    })),
    cables: patch.wires.map(w => ({
      from: { obj: w.sourceObj, port: w.sourcePort },
      to: { obj: w.destObj, port: w.destPort },
    })),
    unsupportedObjects: patch.unsupportedObjects,
  };
  writeFileSync(outPath, JSON.stringify(obj, null, 2) + '\n', 'utf-8');
  return obj;
}

export { parseAxp, toAbdmod, buildModuleIndex, resolveModuleId, KERNEL_MAP };
