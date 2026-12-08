// Auditoria en seco del importador .pd sobre un arbol local de parches.
// Uso: node scripts/pd_archive_audit.mjs [ruta] [--json]
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod, parsePdText } from '../WebUI/src/io/pdImporter.mjs';
import { pdBusOf } from '../WebUI/src/io/pdRouting.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const root = path.resolve(args.find((a) => !a.startsWith('--')) ?? 'D:/desarrollos/ABDSynths/_RESOURCES/puredata');

const loadCatalog = (dir = 'specs/modules') => {
  const map = new Map();
  for (const f of fs.readdirSync(path.resolve(dir)).filter((x) => x.endsWith('.module.json'))) {
    const spec = JSON.parse(fs.readFileSync(path.resolve(dir, f), 'utf8'));
    map.set(spec.id, spec);
  }
  return map;
};

const walk = (dir, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.toLowerCase().endsWith('.pd')) out.push(full);
  }
  return out;
};

const catalog = loadCatalog();
const files = walk(root);
const totals = {
  files: files.length, withObjects: 0, valid: 0, invalid: 0,
  objects: 0, mapped: 0, connects: 0, kept: 0,
  zeroModules: 0, partial: 0, fullCovered: 0,
  gui: 0, busObjects: 0, relevant: 0,
  signalSends: 0, signalRecvs: 0, controlBridges: 0, subpatches: 0, subObjects: 0, subInlets: 0, subOutlets: 0,
  unsupported: 0, warnings: 0,
};
const topUnsupported = new Map();
const topGui = new Map();
const subpatchFiles = [];

// Recuento independiente de subpatches y de los objetos que contienen.
const scanSubpatches = (text) => {
  const out = { subpatches: 0, objects: 0, inlets: 0, outlets: 0 };
  let depth = 0;
  for (const raw of String(text).replace(/\r\n?/g, '\n').split(/;\s*(?:\n|$)/)) {
    const tok = raw.trim().split(/\s+/);
    if (tok[0] === '#N' && tok[1] === 'canvas') { depth += 1; if (depth > 1) out.subpatches += 1; continue; }
    if (tok[0] === '#X' && tok[1] === 'restore') { depth = Math.max(0, depth - 1); continue; }
    if (depth <= 1 || tok[0] !== '#X' || tok[1] !== 'obj') continue;
    out.objects += 1;
    if (tok[4] === 'inlet' || tok[4] === 'inlet~') out.inlets += 1;
    if (tok[4] === 'outlet' || tok[4] === 'outlet~') out.outlets += 1;
  }
  return out;
};

for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  const parsed = parsePdText(text);
  if (parsed.objects.length === 0) continue;
  totals.withObjects += 1;

  const subs = scanSubpatches(text);
  totals.subpatches += subs.subpatches;
  totals.subObjects += subs.objects;
  totals.subInlets += subs.inlets;
  totals.subOutlets += subs.outlets;
  if (subs.subpatches > 0) subpatchFiles.push({ file: path.relative(root, file), ...subs });

  let busObjects = 0;
  for (const obj of parsed.objects) {
    totals.objects += 1;
    const bus = pdBusOf(obj);
    if (!bus) continue;
    busObjects += 1;
    if (bus.dir === 'send') totals.signalSends += 1;
    else if (bus.dir === 'recv') totals.signalRecvs += 1;
    else totals.controlBridges += 1;
  }
  totals.busObjects += busObjects;
  totals.connects += parsed.connects.length;

  const res = importPdToAbdmod(text, catalog);
  // El importador ya clasifica GUI/directivas: la auditoria consume esa lista, no la repite.
  const ignored = res.ignoredObjects;
  totals.gui += ignored.length;
  for (const obj of ignored) topGui.set(obj.type, (topGui.get(obj.type) ?? 0) + 1);
  const relevant = parsed.objects.length - busObjects - ignored.length;
  totals.relevant += relevant;
  totals.mapped += res.mappedCount;
  totals.kept += res.patch.cables.length;
  totals.unsupported += res.unsupportedObjects.length;
  totals.warnings += res.warnings.length;
  for (const obj of res.unsupportedObjects) topUnsupported.set(obj.type, (topUnsupported.get(obj.type) ?? 0) + 1);

  const checked = parseAndValidateAbdmod(res.patch, catalog);
  if (checked.ok) totals.valid += 1; else totals.invalid += 1;

  if (res.mappedCount === 0) totals.zeroModules += 1;
  else if (res.mappedCount === relevant) totals.fullCovered += 1;
  else totals.partial += 1;
}

const pct = (n, d) => (d > 0 ? `${((n / d) * 100).toFixed(1)} %` : '0 %');
const summary = {
  root,
  ...totals,
  objectPct: pct(totals.mapped, totals.relevant),
  cablePct: pct(totals.kept, totals.connects),
  unsupportedTop: [...topUnsupported.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15),
  guiTop: [...topGui.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10),
  subpatchFiles: subpatchFiles.slice(0, 10),
};
if (asJson) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  console.log(`pd: ${totals.files} ficheros, ${totals.withObjects} con objetos`);
  console.log(`validos: ${totals.valid}/${totals.withObjects} (invalidos ${totals.invalid})`);
  console.log(`clases: fullCovered ${totals.fullCovered} / partial ${totals.partial} / zeroModules ${totals.zeroModules}`);
  console.log(`objetos: ${totals.objects} (relevantes ${totals.relevant}; GUI/directivas ${totals.gui}; buses ${totals.busObjects})`);
  console.log(`objetos mapeados: ${totals.mapped}/${totals.relevant} (${summary.objectPct})`);
  console.log(`cables conservados: ${totals.kept}/${totals.connects} (${summary.cablePct})`);
  console.log(`buses: senal s~ ${totals.signalSends} / r~ ${totals.signalRecvs}; control silenciados ${totals.controlBridges}`);
  console.log(`subpatches: ${totals.subpatches} en ${subpatchFiles.length} ficheros, objetos ${totals.subObjects}, inlets ${totals.subInlets}, outlets ${totals.subOutlets}`);
  console.log(`avisos: ${totals.warnings}, sin mapear relevantes: ${totals.unsupported}`);
  console.log(`top sin mapear: ${summary.unsupportedTop.map(([k, v]) => `${k}(${v})`).join(' ')}`);
  console.log(`top GUI/directivas: ${summary.guiTop.map(([k, v]) => `${k}(${v})`).join(' ')}`);
}
