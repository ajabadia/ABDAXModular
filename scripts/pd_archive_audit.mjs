// Auditoria en seco del importador .pd sobre un arbol local de parches.
// Uso: node scripts/pd_archive_audit.mjs [ruta] [--json] [--top-files] [--no-snake]
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod, parsePdTextFlattened } from '../WebUI/src/io/pdImporter.mjs';
import { pdBusOf, setSnakeAsBus } from '../WebUI/src/io/pdRouting.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';
import { countIgnored, countPortGap, countUnsupported, createAuditTops, portGapText, sortedTop, top } from './pd_archive_audit_tables.mjs';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const topFiles = args.includes('--top-files');
const root = path.resolve(args.find((a) => !a.startsWith('--')) ?? 'D:/desarrollos/ABDSynths/_RESOURCES/puredata');
// `--no-snake` mide el aporte del bus `snake~` (2 744 contra 2 729 cables) sin parchear el codigo.
const noSnake = args.includes('--no-snake');
if (noSnake) setSnakeAsBus(false);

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

// Las listas de clasificacion y las tablas "top" viven en `pd_archive_audit_tables.mjs`.
const tops = createAuditTops();

const files = walk(root);
const totals = {
  files: files.length, withObjects: 0, valid: 0, invalid: 0,
  objects: 0, mapped: 0, connects: 0, kept: 0,
  baseObjects: 0, baseMapped: 0, baseKept: 0, baseConnects: 0, flattenedSubpatches: 0, dropped: {},
  zeroModules: 0, partial: 0, fullCovered: 0,
  gui: 0, message: 0, directive: 0, ignored: 0, busObjects: 0, relevant: 0,
  signalSends: 0, signalRecvs: 0, signalLinks: 0, controlBridges: 0, snakeBuses: 0, subpatches: 0, subObjects: 0, subInlets: 0, subOutlets: 0,
  unsupported: 0, warnings: 0,
};
const subpatchFiles = [];
const flattenGaps = [];
const portPairs = new Map();
const portGaps = new Map();
const perFile = [];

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
  const subs = scanSubpatches(text);
  totals.subpatches += subs.subpatches;
  totals.subObjects += subs.objects;
  totals.subInlets += subs.inlets;
  totals.subOutlets += subs.outlets;
  if (subs.subpatches > 0) subpatchFiles.push({ file: path.relative(root, file), ...subs });

  const parsed = parsePdTextFlattened(text);
  if (parsed.objects.length === 0) continue;
  totals.withObjects += 1;
  totals.flattenedSubpatches += parsed.flattened ?? 0;
  const flattenSkipped = parsed.flattenSkipped ?? {};
  for (const [key, value] of Object.entries(flattenSkipped)) totals[key] = (totals[key] ?? 0) + value;
  for (const gap of parsed.flattenGaps ?? []) flattenGaps.push({ file: path.relative(root, file), ...gap });

  let busObjects = 0;
  for (const obj of parsed.objects) {
    totals.objects += 1;
    const bus = pdBusOf(obj);
    if (!bus) continue;
    busObjects += 1;
    if (bus.dir === 'send') totals.signalSends += 1;
    else if (bus.dir === 'recv') totals.signalRecvs += 1;
    else if (bus.dir === 'control') totals.controlBridges += 1;
    else totals.snakeBuses += 1;
  }
  totals.busObjects += busObjects;
  totals.connects += parsed.connects.length;

  const res = importPdToAbdmod(text, catalog);
  const base = importPdToAbdmod(text, catalog, { flatten: false });
  totals.baseObjects += base.parsed.objects.length;
  totals.baseMapped += base.mappedCount;
  totals.baseKept += base.patch.cables.length;
  totals.baseConnects += base.parsed.connects.length;
  // El importador ya clasifica GUI/directivas: la auditoria consume esa lista, no la repite.
  const ignored = res.ignoredObjects;
  totals.ignored += ignored.length;
  for (const obj of ignored) {
    const kind = countIgnored(tops, obj);
    if (kind === 'message') totals.message += 1;
    else if (kind === 'gui') totals.gui += 1;
    else totals.directive += 1;
  }
  const relevant = parsed.objects.length - busObjects - ignored.length;
  totals.relevant += relevant;
  totals.mapped += res.mappedCount;
  totals.kept += res.patch.cables.length;
  totals.unsupported += res.unsupportedObjects.length;
  totals.warnings += res.warnings.length;
  totals.signalLinks += res.busLinks ?? 0;
  for (const [key, n] of Object.entries(res.dropped ?? {})) totals.dropped[key] = (totals.dropped[key] ?? 0) + n;
  for (const gap of res.droppedPorts ?? []) {
    portPairs.set(`${gap.cause ?? 'port'}:${gap.pair}`, (portPairs.get(`${gap.cause ?? 'port'}:${gap.pair}`) ?? 0) + 1);
    countPortGap(portGaps, gap);
  }
  if (topFiles) perFile.push({ file: path.relative(root, file), lost: parsed.connects.length - res.patch.cables.length, connects: parsed.connects.length });
  for (const obj of res.unsupportedObjects) countUnsupported(tops, obj.type);

  const checked = parseAndValidateAbdmod(res.patch, catalog);
  if (checked.ok) totals.valid += 1; else totals.invalid += 1;

  if (res.mappedCount === 0) totals.zeroModules += 1;
  else if (res.mappedCount === relevant) totals.fullCovered += 1;
  else totals.partial += 1;
}

const pct = (n, d) => (d > 0 ? `${((n / d) * 100).toFixed(1)} %` : '0 %');
const summary = {
  root,
  noSnake,
  ...totals,
  objectPct: pct(totals.mapped, totals.relevant),
  cablePct: pct(totals.kept, totals.connects),
  gainObjects: totals.objects - totals.baseObjects,
  gainMapped: totals.mapped - totals.baseMapped,
  gainKept: totals.kept - totals.baseKept,
  unsupportedTop: sortedTop(tops.unsupported, 15),
  unmapped: Object.fromEntries(Object.entries(tops.unmapped).map(([k, m]) => [k, sortedTop(m, 8)])),
  plumbing: { objects: tops.plumbing.count, types: tops.plumbing.types.size },
  guiTop: sortedTop(tops.gui, 10),
  messageTop: sortedTop(tops.message, 10),
  directiveTop: sortedTop(tops.directive, 10),
  subpatchFiles: subpatchFiles.slice(0, 10),
  flattenGaps,
  portPairs: sortedTop(portPairs, 12),
  portByType: Object.fromEntries([...portGaps].map(([key, map]) => [key, sortedTop(map, 8)])),
  topFiles: topFiles ? perFile.sort((a, b) => b.lost - a.lost).slice(0, 10) : undefined,
};
if (asJson) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  console.log(`pd: ${totals.files} ficheros, ${totals.withObjects} con objetos${noSnake ? ' (sin bus snake~)' : ''}`);
  console.log(`validos: ${totals.valid}/${totals.withObjects} (invalidos ${totals.invalid})`);
  console.log(`clases: fullCovered ${totals.fullCovered} / partial ${totals.partial} / zeroModules ${totals.zeroModules}`);
  console.log(`objetos: ${totals.objects} (relevantes ${totals.relevant}; GUI ${totals.gui}; mensaje/datos ${totals.message}; directivas ${totals.directive}; buses ${totals.busObjects})`);
  console.log(`objetos mapeados: ${totals.mapped}/${totals.relevant} (${summary.objectPct})`);
  console.log(`cables conservados: ${totals.kept}/${totals.connects} (${summary.cablePct}); conectores conservados: ${totals.connects - Object.values(totals.dropped).reduce((a, b) => a + b, 0)}/${totals.connects}; perdidos por causa: sin mapear ${totals.dropped.unmapped ?? 0}, puerto inexistente ${totals.dropped.port ?? 0}, multicanal ${totals.dropped.multichannel ?? 0}, sin salida ${totals.dropped.noOutlet ?? 0}, inlet de control ${totals.dropped.controlInlet ?? 0}, bus sin destino ${totals.dropped.busTarget ?? 0}, bus sin fuente ${totals.dropped.busSource ?? 0}, bus de control ${totals.dropped.controlBus ?? 0}, sin objeto ${totals.dropped.dangling ?? 0}`);
  // Las dos lineas siguientes mezclan las tres causas: el prefijo dice cual es cada cable.
  console.log(`cables sin puerto por pareja (causa:pareja): ${top(portPairs, 8)}`);
  console.log(`cables sin puerto por tipo y outlet (causa:tipo.lado#outlet): ${portGapText(portGaps)}`);
  if (topFiles) for (const row of summary.topFiles) console.log(`cables perdidos: ${row.file} ${row.lost}/${row.connects}`);
  console.log(`base sin aplanar (flatten:false): objetos ${totals.baseObjects} (mapeados ${totals.baseMapped}), cables ${totals.baseKept}/${totals.baseConnects} (${pct(totals.baseKept, totals.baseConnects)}); aplanado: +${summary.gainObjects} objetos, +${summary.gainMapped} modulos, +${summary.gainKept} cables -> ${totals.kept}/${totals.connects} (${summary.cablePct})`);
  // Los tres grupos se leen por separado: solo `flattenedSubpatches` sube la cobertura.
  console.log(`MVP aplana: ${totals.flattenedSubpatches} de ${totals.subpatches} subpatches (${pct(totals.flattenedSubpatches, totals.subpatches)}); fuera: ${totals.skippedConnected} conectados al padre, ${totals.skippedEmpty} vacios, ${totals.skippedOrphan} anidados bloqueados (suma ${totals.flattenedSubpatches + totals.skippedConnected + totals.skippedEmpty + totals.skippedOrphan})`);
  for (const gap of flattenGaps) console.log(`hueco conocido: ${gap.file} "${gap.canvas}" objetos ${gap.objects} (inlets ${gap.inlets}, outlets ${gap.outlets})`);
  console.log(`buses: objetos de senal s~ ${totals.signalSends} / r~ ${totals.signalRecvs}; snake~ ${totals.snakeBuses}; enlaces de senal ${totals.signalLinks}; control silenciados ${totals.controlBridges}`);
  console.log(`subpatches: ${totals.subpatches} en ${subpatchFiles.length} ficheros, objetos ${totals.subObjects}, inlets ${totals.subInlets}, outlets ${totals.subOutlets}`);
  console.log(`avisos: ${totals.warnings}, sin mapear relevantes: ${totals.unsupported}; aritmetica/fontaneria: ${tops.plumbing.count} objetos en ${tops.plumbing.types.size} tipos; silenciados de mensaje/datos: ${totals.message} (de ${totals.ignored})`);
  console.log(`sin mapear DSP: ${top(tops.unmapped.dsp)}`);
  console.log(`sin mapear DSP-matematico: ${top(tops.unmapped.dspMath)}`);
  console.log(`sin mapear infra DSP: ${top(tops.unmapped.infra)}`);
  console.log(`sin mapear control musical: ${top(tops.unmapped.control)}`);
  console.log(`top sin mapear: ${top(tops.unsupported, 15)}`);
  console.log(`top GUI: ${summary.guiTop.map(([k, v]) => `${k}(${v})`).join(' ')}`);
  console.log(`top mensaje/datos: ${summary.messageTop.map(([k, v]) => `${k}(${v})`).join(' ')}`);
  console.log(`top directivas: ${summary.directiveTop.map(([k, v]) => `${k}(${v})`).join(' ')}`);
  console.log(`ruido silenciado: ${totals.ignored} (GUI ${totals.gui}, mensaje ${totals.message}, directivas ${totals.directive})`);
}
