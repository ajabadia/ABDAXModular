// CLI de la auditoria .axo vs indice Ksoloti. La logica vive en scripts/lib.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_AXO_ROOT, FALLBACK_AXO_ROOT, DOC_FILE } from './lib/axoloti_catalog.mjs';
import { audit, portableSummary } from './lib/axoloti_audit_core.mjs';
import { formatReport } from './lib/axoloti_report.mjs';

function parseArgs(argv) {
  let axoRoot = process.env.AXOLOTI_OBJECTS_ROOT || '';
  for (let i = 0; i < argv.length; ++i) {
    if (argv[i].startsWith('--axo-root=')) axoRoot = argv[i].slice('--axo-root='.length);
    else if (argv[i] === '--axo-root' && argv[i + 1]) axoRoot = argv[++i];
  }
  return { axoRoot };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  let axoRoot = args.axoRoot || DEFAULT_AXO_ROOT;
  if (!fs.existsSync(axoRoot) || !fs.statSync(axoRoot).isDirectory()) {
    if (!args.axoRoot && fs.existsSync(FALLBACK_AXO_ROOT)) {
      axoRoot = FALLBACK_AXO_ROOT;
      console.error(`aviso: no existe ${DEFAULT_AXO_ROOT}; usando ${FALLBACK_AXO_ROOT}`);
    } else {
      console.error(`error: no existe el directorio de objetos .axo: ${axoRoot}`);
      process.exit(1);
    }
  }

  const result = audit(axoRoot, DEFAULT_AXO_ROOT);
  const report = formatReport(result);
  if (process.argv.includes('--check'))
  {
    const current = fs.existsSync(DOC_FILE) ? fs.readFileSync(DOC_FILE, 'utf8') : '';
    if (current !== `${report}\n`)
    {
      console.error('informe desactualizado: ejecuta node scripts/axoloti_vs_ksoloti_diff.mjs');
      process.exit(1);
    }
    console.log('docs/axoloti-vs-ksoloti.md al dia');
    process.exit(0);
  }
  fs.writeFileSync(DOC_FILE, `${report}\n`, 'utf8');
  process.stdout.write(`${report}\n`);
  console.log('');
  console.log(`resumen: axo=${result.axoCount} indice=${result.indexCount} ambos=${result.matched} solo-axo=${result.onlyAxo.length} solo-indice=${result.onlyIndex.length}`);
  const summary = portableSummary(result);
  console.log(`portable: total=${summary.total} iguales=${summary.equal} distintos=${summary.different} solo-indice=${summary.indexOnly} solo-axo=${summary.axoOnly} ninguno=${summary.neither}`);
}
