import fs from 'node:fs';
import path from 'node:path';

export { resolveExport } from '../../WebUI/src/io/resolveExport.mjs';

export function loadCatalog(dir) {
  const catalog = new Map();
  const files = fs.readdirSync(dir).filter((name) => name.endsWith('.module.json')).sort();
  for (const file of files) {
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    catalog.set(manifest.id, manifest);
  }
  return catalog;
}

export const readPatch = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
