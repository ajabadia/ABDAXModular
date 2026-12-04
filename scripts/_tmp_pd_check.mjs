import fs from 'node:fs';
import path from 'node:path';
import { loadCatalog, resolveExport } from './export/resolveExportGraph.mjs';
import { emitPd } from '../WebUI/src/io/emitPd.mjs';
import { importPdToAbdmod, verifyPdTables } from '../WebUI/src/io/pdImporter.mjs';

const root = path.resolve('.');
const catalog = loadCatalog(path.join(root, 'specs', 'modules'));
const slugs = ['additive_organ_bell', 'sync_duet_lead', 'generative_lfsr_perc', 'ambient_pink_notch', 'polyrhythm_counter_seq'];
console.log('verifyPdTables:', verifyPdTables(catalog));
for (const slug of slugs) {
  const patch = JSON.parse(fs.readFileSync(path.join(root, 'specs', 'fixtures', `${slug}.abdmod`), 'utf8'));
  const graph = resolveExport({ catalog, patch });
  const warnings = [];
  const pd = emitPd(graph, warnings);
  const res = importPdToAbdmod(pd, catalog);
  console.log(`\n${slug}: modules ${res.mappedCount}/${graph.modules.length}, cables ${res.patch.cables.length}/${graph.cables.length}`);
  console.log('emit warnings:', warnings);
  console.log('import warnings:', res.warnings);
  console.log('unsupported:', res.unsupportedObjects.map((o) => o.type));
  console.log('module ids:', res.patch.rack.modules.map((m) => m.moduleId).join(', '));
}
