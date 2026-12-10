/**
 * Escaner de candidatos externos: axoloti-contrib / ksoloti-contrib (.axo) y Pure Data (src, extra, doc).
 * Solo lectura sobre las fuentes; escribe docs/contrib-y-puredata-candidatos.md.
 * Uso: node scripts/scan_contrib_and_pd.mjs [--check] (--check compara sin escribir y sale 1 si difiere)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CURATED, FIRST_PORTS, REJECTED, SOURCE_ROOTS } from './curated_candidates.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AXO_DIRS = [`${SOURCE_ROOTS.axoloti}/objects`, `${SOURCE_ROOTS.ksoloti}/objects`];
const PD_DIR = SOURCE_ROOTS.pd;
const OUT = path.join(ROOT, 'docs', 'contrib-y-puredata-candidatos.md');

const CATEGORIES = [
  ['Osciladores / Braids / Modelado fisico', /osc|vco|braid|karplus|physical|model|modal|string|waveguide|bowed|pluck|wavetable|supersaw|tablemorph/],
  ['Percusion', /drum|kick|snare|\bhats?\b|perc|\b(clap|tom|rim|cowbell|shaker)s?\b|cymbal|anakick|\bdr[0-9]|\bbd[0-9]|\bcy[0-9]/],
  ['Filtros', /filter|vcf|ladder|svf|comb(?!iner)|formant|resonat|notch|bob~/],
  ['FX / Reverb / Delay', /reverb|rev[123]|delay|echo|chorus|flanger|phaser|shimmer|granular|pitch|vocoder|ensemble|complex-mod|satur|\bsat\b|waveshap|shaper|distort|overdrive|dist|fold|hilbert/],
  ['Secuenciadores / Euclideos / Logica', /seq|euclid|clock|gate|logic|trigger|lfsr|turing|divider|counter|choice|pique|loop~/],
];

const walk = (dir, ext, acc = []) => {
  let list = [];
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return acc; }
  for (const entry of list) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, ext, acc);
    else if (entry.name.endsWith(ext)) acc.push(full);
  }
  return acc;
};
const read = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return ''; } };
const unescapeXml = (s) => String(s).replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const block = (xml, name) => (xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`)) ?? [])[1] ?? '';
const named = (xml) => [...xml.matchAll(/<([a-zA-Z0-9_.]+)\s+name="([^"]+)"/g)].map((m) => `${m[2]}:${m[1]}`);
const arraysRam = (code) => [...code.matchAll(/\[\s*(\d+)\s*\]/g)].reduce((sum, m) => sum + Number(m[1]) * 4, 0);

const parseAxo = (file) => {
  const xml = read(file);
  const id = (xml.match(/<obj\.normal id="([^"]+)"/) ?? [])[1] ?? path.basename(file, '.axo');
  const description = unescapeXml(block(xml, 'sDescription').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const inlets = named(block(xml, 'inlets'));
  const outlets = named(block(xml, 'outlets'));
  const params = named(block(xml, 'params'));
  const decl = (xml.match(/<code\.declaration><!\[CDATA\[([\s\S]*?)\]\]>/) ?? [])[1] ?? '';
  const sram = arraysRam(decl);
  const sdram = /salloc|SDRAM|sdram/i.test(xml) ? Math.max(sram * 4, 4096) : 0;
  return {
    source: 'axo', id, file: path.relative(path.dirname(AXO_DIRS[0]), file).replace(/\\/g, '/'),
    library: file.includes('ksoloti-contrib') ? 'ksoloti-contrib' : 'axoloti-contrib',
    description, inlets, outlets, params, sram, sdram,
    profile: sdram > 0 ? 'desktop_only' : 'portable',
  };
};

const parsePd = (file) => {
  const src = read(file);
  if (!/class_new/.test(src)) return [];
  const signals = (src.match(/CLASS_ADD\s*\(\s*dspobj\s*,\s*"signal"\s*\)/g) ?? []).length;
  const floats = (src.match(/CLASS_ADD\s*\(\s*[a-z]+\s*,\s*"float"\s*\)/gi) ?? []).length;
  const mem = [...src.matchAll(/getbytes\s*\([^,]+,\s*([0-9]+)\s*\*/g)].reduce((s, m) => s + Number(m[1]) * 4, 0);
  // Solo los constructores reales: class_new(gensym("nombre"), ...).
  const names = [...src.matchAll(/class_new\s*\(\s*gensym\s*\(\s*"([^"]+)"\s*\)/g)].map((m) => m[1]).filter((n) => !n.startsWith('#') && !/^[^a-z]/i.test(n));
  return names.map((name) => ({
    source: 'pd', id: name, file: path.relative(PD_DIR, file).replace(/\\/g, '/'), library: 'pure-data',
    description: `externo C de Pure Data (${signals} senal, ${floats} control)`, inlets: [], outlets: [], signals,
    params: Array.from({ length: Math.min(floats, 6) }, (_, i) => `float${i + 1}`), sram: 0, sdram: mem, profile: 'puredata',
  }));
};
// Abstracciones de extra: su patch declara inlets/outlets y cajas float en texto.
const parsePdAbstraction = (file) => {
  const name = path.basename(file, '.pd');
  if (name.endsWith('-help') || /^[0-9]/.test(name) || /-(final|stage)$/.test(name)) return null;
  const src = read(file);
  const count = (re) => (src.match(re) ?? []).length;
  return {
    source: 'pd', id: name, file: path.relative(PD_DIR, file).replace(/\\/g, '/'), library: 'pure-data',
    description: 'abstraccion .pd de extra', inlets: [], outlets: [], signals: count(/#X obj \d+ \d+ inlet\b/g),
    params: Array.from({ length: Math.min(count(/#X obj \d+ \d+ f \d/g), 6) }, (_, i) => `float${i + 1}`),
    sram: 0, sdram: count(/delwrite~/g) * 65536, profile: 'puredata',
  };
};

const normalize = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
// Solo el catalogo propio cuenta como implementado. El indice Ksoloti tambien lista los arboles
// de contrib, asi que usarlo como filtro vaciaba el inventario.
const knownIds = new Set();
for (const file of fs.readdirSync(path.join(ROOT, 'specs', 'modules'))) {
  if (file.endsWith('.module.json')) knownIds.add(normalize(file.replace('.module.json', '')));
}
const ksolotiIndex = JSON.parse(read(path.join(ROOT, 'specs', 'ksoloti', 'ksoloti_index.json')));
const indexIds = new Set(Object.values(ksolotiIndex).map((entry) => normalize(entry?.id ?? '')).filter(Boolean));
const isKnown = (id) => knownIds.has(normalize(id));

const axoFiles = AXO_DIRS.flatMap((dir) => walk(dir, '.axo'));
const pdFiles = walk(path.join(PD_DIR, 'src'), '.c');
const pdAbstractions = walk(path.join(PD_DIR, 'extra'), '.pd');
const axoObjects = axoFiles.map(parseAxo);
const pdAbstractionObjects = pdAbstractions.map(parsePdAbstraction).filter(Boolean);
const pdObjects = [...pdFiles.flatMap(parsePd), ...pdAbstractionObjects];

// Manda el id: la descripcion libre menciona "filtro" o "gate" en objetos que no lo son.
// Utilidades de parchado/mensajes: su nombre contiene "string" o "gate" pero no hacen DSP.
const UTIL = /\/patching\/|\/disp\/|\/settings\/|^print string$|^string [0-9]|^automux|^(send|receive) string|^invcf/;
const categoryOf = (obj) => (UTIL.test(`${obj.id} ${obj.file}`) ? '' : CATEGORIES.find(([, re]) => re.test(obj.id.toLowerCase()))?.[0] ?? '');

// Un .axo sin parametros pero con inlets y outlets sigue siendo DSP utilizable (turing, gateEuclid).
const hasIo = (obj) => (obj.source === 'pd'
  ? (obj.signals ?? 0) >= 1 || obj.params.length >= 1
  : obj.inlets.length >= 1 && obj.outlets.length >= 1);
const allObjects = [...axoObjects, ...pdObjects];
// Inventario: todo lo que no esta ya implementado y tiene puertos o categoria, sin recortes.
const pool = allObjects.filter((obj) => obj.id && !isKnown(obj.id) && categoryOf(obj) && hasIo(obj));
const duplicates = allObjects.filter((obj) => isKnown(obj.id)).length;
// Indexado no es portado: se informa aparte y el objeto sigue en el inventario.
const indexed = allObjects.filter((obj) => !isKnown(obj.id) && indexIds.has(normalize(obj.id))).length;
const filtered = allObjects.length - pool.length - duplicates;
const byId = (a, b) => a.id.toLowerCase().localeCompare(b.id.toLowerCase());
// Score solo con propiedades medibles: 2 por parametro (hasta 5), 2 por puerto DSP (hasta 6) y 3 si no
// reserva SDRAM. Sin BOOST por nombre ni bonus de familia: se recalcula a mano con las columnas de la tabla.
const scoreOf = (obj) => 2 * Math.min(obj.params.length, 5)
  + 2 * Math.min(obj.inlets.length + obj.outlets.length + (obj.signals ?? 0), 6)
  + (obj.sdram > 0 ? 0 : 3);
const inventory = CATEGORIES.map(([category]) => [category, pool
  .filter((obj) => categoryOf(obj) === category)
  .sort((a, b) => scoreOf(b) - scoreOf(a) || byId(a, b))]);

// La seleccion no se calcula: se lee de CURATED (scripts/curated_candidates.mjs), que lleva el motivo.
// El fichero ancla cada entrada: con ids repetidos (euclid, 2Dtablemorph) el id solo no basta.
const findIn = ({ file }) => pool.find((obj) => obj.file === file) ?? allObjects.find((obj) => obj.file === file);
const curated = CURATED.map((entry) => ({ ...entry, obj: findIn(entry) ?? null }));
const first = curated.slice(0, FIRST_PORTS.length);
const missing = curated.filter((row) => !row.obj).map((row) => `${row.id} (${row.file})`);
const motivoOf = (obj) => curated.find((row) => row.obj === obj)?.motivo ?? '-';
const kb = (bytes) => (!bytes ? '-' : bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`);
const fmtRam = (obj) => `${kb(obj.sram)} / ${kb(obj.sdram)}`;
const ports = (obj) => {
  if (obj.source === 'pd') return obj.signals ? `${obj.signals} senal` : 'control';
  return `${obj.inlets.length} in / ${obj.outlets.length} out`;
};

const params = (obj) => (obj.params.length ? obj.params.slice(0, 5).join(', ') + (obj.params.length > 5 ? ` (+${obj.params.length - 5})` : '') : '-');
const table = (head, rows) => [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((cells) => `| ${cells.join(' | ')} |`)].join('\n');
const sourceOf = (row) => (row.obj ? `${row.obj.library}: ${row.obj.file}` : 'no encontrado en las fuentes');

const lines = [
  '# Inventario de axoloti-contrib, ksoloti-contrib y Pure Data',
  '',
  'Generado por `scripts/scan_contrib_and_pd.mjs` (solo lectura sobre las fuentes externas).',
  '',
  `- Objetos .axo escaneados: ${axoObjects.length} (${AXO_DIRS.length} arboles de contrib).`,
  `- Externos Pure Data en src: ${pdObjects.length}; abstracciones .pd en extra: ${pdAbstractions.length}.`,
  `- Descartados: ${duplicates} ya en specs/modules; ${filtered} sin puertos DSP o sin categoria.`,
  `- En ksoloti_index.json pero no en specs/modules: ${indexed} (siguen como candidatos: indexado no es portado).`,
  `- Inventario: ${pool.length} objetos, todos listados abajo sin recortes, en orden de score descendente.`,
  `- Score: 2 x parametro (max 5) + 2 x puerto DSP (max 6) + 3 si no reserva SDRAM; sin BOOST por nombre ni bonus de familia.`,
  `- Primer lote: ${first.length} objetos elegidos a mano por tema (${[...new Set(FIRST_PORTS.map((entry) => entry.theme))].join(', ')}) y ordenados por orden de porte.`,
  `- Seleccion curada: ${curated.length} objetos de CURATED, cada uno con su fichero y motivo; CURATED sustituye a las garantias por minimos y el score solo ordena la tabla. Sin encontrar en las fuentes: ${missing.length ? missing.join(', ') : 'ninguno'}.`,
  '',
  'RAM: SRAM = arrays declarados en `code.declaration` (4 bytes por celda); SDRAM = reservas `salloc`/SDRAM o el mayor de ambos. Perfil: `desktop_only` si reserva SDRAM, `puredata` para los externos de PD, `portable` el resto.',
  '',
];
for (const [category, rows] of inventory) {
  lines.push(`## Inventario: ${category} (${rows.length}, por score)`, '', table(['Objeto', 'Score', 'Motivo', 'Fuente', 'Puertos', 'Parametros', 'SRAM / SDRAM', 'Perfil'], rows.map((obj) => [obj.id, scoreOf(obj), motivoOf(obj), `${obj.library}: ${obj.file}`, ports(obj), params(obj), fmtRam(obj), obj.profile])), '');
}
lines.push('## Primer lote (orden de porte)', '', 'Elegidos a mano por tema; la tabla va en el orden en que se portarian. El fichero ancla cada entrada y el motivo dice por que esta.', '', table(['#', 'Objeto', 'Tema', 'Fuente', 'Motivo'], first.map((row, i) => [i + 1, row.id, row.theme, sourceOf(row), row.motivo])), '');
lines.push('## Seleccion curada', '', 'Sale de `CURATED` en `scripts/curated_candidates.mjs`: cada objeto esta por su motivo, no por puntuacion. El score no elige la seleccion, solo ordena la tabla de inventario, que no recorta nada.', '', table(['Objeto', 'Categoria', 'Fuente', 'Motivo'], curated.map((row) => [row.id, row.obj ? categoryOf(row.obj) : '-', sourceOf(row), row.motivo])), '');
lines.push('## Revisados y descartados a mano', '', table(['Objeto', 'Motivo'], REJECTED.map((row) => [row.id, row.motivo])), '');
lines.push('## Como leer la tabla', '', '- Los .axo son objetos de Ksoloti: se pueden portar reescribiendo su DSP en C++ del motor compartido.', '- Los externos y abstracciones de Pure Data marcan ideas de algoritmo (rev1-3, hilbert, bonk, sigmund), no codigo reutilizable directo.', '- Un `desktop_only` reserva memoria dinamica: en WebAssembly hay que acotar el buffer antes de portarlo.', '- Percusion: en las fuentes solo hay bombos, DR0/CY3 y calculadores de kick; no existen snare ni clap dedicados.', '');
const markdown = lines.join('\n');
if (process.argv.includes('--check')) {
  const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (current !== markdown) {
    console.error('informe desactualizado: ejecuta node scripts/scan_contrib_and_pd.mjs');
    process.exit(1);
  }
  console.log('docs/contrib-y-puredata-candidatos.md al dia');
  process.exit(0);
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, markdown);

console.log(`axo ${axoObjects.length} | pd externos ${pdObjects.length} | pd abstracciones ${pdAbstractions.length}`);
console.log(`duplicados descartados: ${duplicates} | inventario: ${pool.length} | curados: ${curated.length}`);
if (missing.length) console.log(`curados que no estan en las fuentes: ${missing.join(', ')}`);
for (const [category, rows] of inventory) console.log(`${category}: ${rows.length}`);
console.log(`escrito: ${path.relative(ROOT, OUT)}`);
