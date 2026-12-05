// Auditoria de cobertura de los contratos Roland AIRA Modular frente al catalogo ABD.
// Uso: node scripts/audit_aira_contracts.mjs  (solo lectura sobre ABDShared/Contracts,
// ABDSharedCode/LutDSP/models y specs/modules; escribe docs/roland-aira-cobertura.md).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_PATHS = {
  contractsDir: 'D:/desarrollos/ABDSynths/ABDShared/Contracts',
  modelsDir: 'D:/desarrollos/ABDSynths/ABDSharedCode/LutDSP/models',
  modulesDir: path.join(ROOT, 'specs', 'modules'),
  outFile: path.join(ROOT, 'docs', 'roland-aira-cobertura.md'),
};
export const UNIT_FILES = ['bitrazer', 'demora', 'scooper', 'torcido'];
export const STATUSES = ['cubierto', 'listo', 'medicion', 'dsp'];

// Tabla curada: [id, estado, moduleIds, fidelidad, nota, modelo LUT opcional].
// cubierto = modulo ABD con moduleId exacto; listo = contrato y activo reutilizables;
// medicion = falta medir con abdaudiolab; dsp = falta DSP nuevo.
export const AIRA_MAP = [
  ['filter_24db', 'cubierto', 'bitrazer_vcf', 'medido', 'Unica respuesta AIRA medida.', 'roland_aira_bitrazer_filter'],
  ['filter_18db', 'cubierto', 'tb303_vcf', 'funcional', 'Ladder de diodos de 3 polos; falta LUT AIRA.'],
  ['filter_12db_hpf', 'cubierto', 'highpass', 'funcional', 'Pendiente comparar la pendiente real a 12 dB/oct.'],
  ['filter_bpf', 'cubierto', 'bandpass', 'funcional', 'Sin Q medido del contrato.'],
  ['formant_filter', 'medicion', '', '-', 'No hay filtro de formantes vocal; medir A-E-I-O-U con abdaudiolab.'],
  ['svf_filter', 'cubierto', 'multimode_svf', 'funcional', 'Falta la morfologia continua de modo del contrato.'],
  ['tube_clip', 'cubierto', 'analog_overdrive', 'funcional', 'Curva de valvula y bias sin medir.'],
  ['overdrive', 'cubierto', 'stomp_drive', 'funcional', 'Tono y drive portables; falta curva AIRA.'],
  ['distortion_hard', 'cubierto', 'wave_shaper', 'funcional', 'Clipper de diodos duro; validar umbral.'],
  ['bit_crusher', 'cubierto', 'bitcrusher', 'funcional', 'Bits y decimacion ya portados.'],
  ['fuzz_germanium', 'dsp', '', '-', 'Sin topologia de fuzz ni bias de germanio en el catalogo.'],
  ['adsr_envelope', 'cubierto', 'adsr', 'funcional', 'Curvas por etapa pendientes de medicion.'],
  ['ar_envelope', 'cubierto', 'env_ad', 'funcional', 'Equivalente directo.'],
  ['lfo_modulator', 'cubierto', 'lfo', 'funcional', 'Formas y rango del contrato cubiertos.'],
  ['dual_lfo', 'listo', 'lfo', 'funcional', 'Portar como lfo x2 + cross-mod con vca/math_ops.'],
  ['short_delay', 'cubierto', 'bbd_delay_mn3207', 'funcional', 'Delay corto BBD con vibrato.'],
  ['long_tape_delay', 'cubierto', 'tape_delay', 'funcional', 'Wow/flutter y saturacion ya implementados.'],
  ['chorus_ensemble', 'cubierto', 'chorus', 'funcional', 'Falta el modo ensemble estereo BBD.'],
  ['flanger_bbd', 'cubierto', 'flanger', 'funcional', 'Regeneracion y delay manual cubiertos.'],
  ['phaser_4stage', 'cubierto', 'phaser4', 'funcional', 'Barrido logaritmico ya implementado.'],
  ['ring_modulator', 'cubierto', 'ring_mod', 'funcional', 'Portadora interna de tres formas.'],
  ['compressor', 'cubierto', 'fair_comp', 'funcional', 'Falta medir ratio y release reales.'],
  ['noise_generator', 'cubierto', 'pink_noise', 'funcional', 'Morfologia blanco-rosa-marron del contrato.'],
  ['sample_and_hold', 'cubierto', 'sample_and_hold', 'funcional', 'Slew y salida de vactrol cubiertos.'],
  ['slew_limiter', 'cubierto', 'slew_limiter', 'funcional', 'Rise y fall independientes.'],
  ['vca_linear_exp', 'cubierto', 'vca', 'funcional', 'Respuesta lin/exp seleccionable.'],
  ['mixer_4ch', 'cubierto', 'mixer', 'funcional', 'Cuatro canales DC-coupled.'],
  ['stereo_panner', 'cubierto', 'auto_pan', 'funcional', 'Paneo constante con LFO de profundidad.'],
  ['phase_inverter', 'cubierto', 'polarizer', 'funcional', 'Escala -1 a +1 con CV.'],
  ['pitch_transposer', 'cubierto', 'pitch_shifter', 'funcional', 'Micro-granos con mezcla directa.'],
  ['custom_waveshaper', 'cubierto', 'wavefolder', 'funcional', 'Falta el orden polinomico par/impar del contrato.'],
];
// Tabla curada de unidades: [slug, estado, moduleIds, fidelidad, nota].
export const UNIT_MAP = [
  ['bitrazer', 'cubierto', 'bitrazer_vcf,bitcrusher', 'medido', 'Filtro medido y crusher portados; quedan GRF 5/6.'],
  ['demora', 'cubierto', 'tape_delay,bbd_delay_mn3207', 'funcional', 'Delay de alta resolucion; falta LUT de color.'],
  ['scooper', 'dsp', '', '-', 'Scatter y looper granular sin equivalente directo.'],
  ['torcido', 'medicion', 'stomp_drive,analog_overdrive', 'funcional', 'Curva de distorsion y tone del hardware sin medir.'],
];

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};
const safeReaddir = (dir) => {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
};

export function readCatalog(modulesDir = DEFAULT_PATHS.modulesDir) {
  const catalog = new Map();
  for (const file of safeReaddir(modulesDir).filter((name) => name.endsWith('.module.json'))) {
    const spec = readJson(path.join(modulesDir, file)) || {};
    const meta = spec.metadata || {};
    if (spec.id) catalog.set(spec.id, { id: spec.id, name: meta.name || spec.id, family: meta.family || '', params: Object.keys(spec.params || {}).length });
  }
  return catalog;
}

export function readLutModels(modelsDir = DEFAULT_PATHS.modelsDir) {
  return safeReaddir(modelsDir).filter((name) => /^lut_.+\.json$/.test(name)).map((name) => {
    const data = readJson(path.join(modelsDir, name)) || {};
    return { file: name, id: name.replace(/\.json$/, ''), hardware: data.hardwareName || '' };
  }).sort((a, b) => a.id.localeCompare(b.id));
}

function resolve(entry, catalog, lutIds) {
  const [id, status, moduleIds, fidelity, note, lutModel = ''] = entry;
  const ids = moduleIds ? moduleIds.split(',').filter(Boolean) : [];
  const missing = ids.filter((moduleId) => !catalog.has(moduleId));
  const lut = lutModel && lutIds.has(`lut_${lutModel}`) ? `lut_${lutModel}` : '';
  const extra = missing.length ? ` moduleId ausente del catalogo: ${missing.join(', ')}.` : '';
  return { id, status: missing.length ? 'dsp' : status, moduleIds: ids, missing, fidelity, note: `${note}${extra}`.trim(), lut };
}

export function auditAira(paths = {}) {
  const dirs = { ...DEFAULT_PATHS, ...paths };
  const catalog = readCatalog(dirs.modulesDir);
  const luts = readLutModels(dirs.modelsDir);
  const lutIds = new Set(luts.map((lut) => lut.id));
  const functions = (readJson(path.join(dirs.contractsDir, 'roland_aira_submodules.json')) || {}).functions || [];

  const rows = AIRA_MAP.map((entry) => {
    const fn = functions.find((candidate) => candidate.id === entry[0]) || {};
    return { ...resolve(entry, catalog, lutIds), index: (fn.name || '').match(/^\d+/)?.[0] || '',
      name: fn.name || entry[0], blockType: fn.blockType || '-',
      controls: (fn.controls || []).map((control) => control.name), inContract: Boolean(fn.id) };
  });

  const units = UNIT_FILES.flatMap((slug) => {
    const doc = readJson(path.join(dirs.contractsDir, `roland_aira_${slug}.json`));
    const entry = UNIT_MAP.find((candidate) => candidate[0] === slug);
    if (!doc || !entry) return [];
    const fn = (doc.functions || [])[0] || {};
    return [{ ...resolve(entry, catalog, lutIds), slug, name: doc.displayName || slug,
      function: fn.name || '-', blockType: fn.blockType || '-',
      controls: (fn.controls || []).map((control) => control.name),
      modelIdHex: (doc.midiIdentification && doc.midiIdentification.modelIdHex) || '' }];
  });

  const byStatus = Object.fromEntries(STATUSES.map((status) => [status, rows.filter((row) => row.status === status).length]));
  const summary = {
    catalog: catalog.size, luts: luts.length, submodules: rows.length,
    inContract: rows.filter((row) => row.inContract).length, units: units.length, byStatus,
    pending: byStatus.medicion + byStatus.dsp,
    coverage: rows.length ? Math.round((byStatus.cubierto / rows.length) * 100) : 0,
  };
  return { rows, units, luts, summary };
}
const cell = (value) => String(value === undefined || value === null || value === '' ? '-' : value).replace(/\|/g, '/');
export const table = (headers, rows) => [
  `| ${headers.join(' | ')} |`,
  `| ${headers.map(() => '---').join(' | ')} |`,
  ...rows.map((row) => `| ${row.map(cell).join(' | ')} |`),
].join('\n');
const bulletize = (items) => (items.length ? items.map((item) => `- ${item}`) : ['- Sin pendientes.']).join('\n');

export function renderMarkdown({ rows, units, luts, summary }) {
  const by = (status) => rows.filter((row) => row.status === status);
  const submodules = table(['#', 'Submodulo', 'ID', 'BlockType', 'Controles', 'Estado', 'Modulo ABD', 'Fidelidad', 'LUT', 'Nota'],
    rows.map((row) => [row.index, row.name.replace(/^\d+\.\s*/, ''), row.id, row.blockType,
      row.controls.join(', '), row.status, row.moduleIds.join(', '), row.fidelity, row.lut, row.note]));
  const hardware = table(['Unidad', 'Model ID', 'Funcion', 'BlockType', 'Controles', 'Estado', 'Modulos ABD', 'Fidelidad', 'Nota'],
    units.map((unit) => [unit.name, unit.modelIdHex, unit.function, unit.blockType, unit.controls.join(', '),
      unit.status, unit.moduleIds.join(', '), unit.fidelity, unit.note]));
  const lutTable = table(['Modelo', 'Hardware', 'Uso en AIRA'], luts.map((lut) => [lut.id, lut.hardware, lut.id === 'lut_roland_aira_bitrazer_filter' ? 'filter_24db / BITRAZER' : '-']));
  const blocks = [
    '# Cobertura de contratos Roland AIRA Modular\n\nGenerado por `scripts/audit_aira_contracts.mjs` (solo lectura). No editar a mano:\nlos cambios van en `AIRA_MAP` / `UNIT_MAP` del script y se regenera.',
    '## Fuentes\n\n- `ABDShared/Contracts/roland_aira_submodules.json`: 31 submodulos del motor universal.\n- `ABDShared/Contracts/roland_aira_{bitrazer,demora,scooper,torcido}.json`: 4 unidades.\n- `ABDSharedCode/LutDSP/models/*.json`: respuestas medidas con ABDAudioLab.\n- `specs/modules/*.module.json`: catalogo activo (' + summary.catalog + ' modulos).',
    '## Resumen\n\n' + table(['Metrica', 'Valor'], [
      ['Submodulos auditados', summary.submodules],
      ['Presentes en el contrato', summary.inContract + '/' + summary.submodules],
      ['Cubiertos con moduleId exacto', summary.byStatus.cubierto + ' (' + summary.coverage + '%)'],
      ['Listos para portar', summary.byStatus.listo],
      ['Pendientes de medicion o DSP', summary.pending],
      ['Unidades hardware', summary.units],
      ['LUTs medidas', summary.luts],
    ]) + '\n\nEstados: `cubierto` = modulo ABD con moduleId exacto; `listo` = contrato completo y activo reutilizable;\n`medicion` = falta medir el hardware con `abdaudiolab`; `dsp` = falta DSP nuevo. Fidelidad: `medido` (LUT\nAIRA real) frente a `funcional` (equivalente sin medicion).',
    '## Los 31 submodulos\n\n' + submodules,
    '## Las 4 unidades hardware\n\n' + hardware,
    '## LUTs y modelos medidos\n\n' + lutTable,
    '## Hoja de ruta ejecutable',
    '### AIRA-0 Auditoria viva (hecho)\n\n- Regenerar con `node scripts/audit_aira_contracts.mjs` y validar con `node --test scripts/audit_aira_contracts.test.mjs`.\n- Cada oleada actualiza `AIRA_MAP` del script, nunca el documento.',
    '### AIRA-1 Portar lo que ya tiene activo (sin hardware)\n\n' + bulletize(by('listo').map((row) => `${row.id}: ${row.note} Base: ${row.moduleIds.join(', ')}.`)),
    '### AIRA-2 Medicion con abdaudiolab\n\n' + bulletize(by('medicion').map((row) => `${row.id} (${row.name}): ${row.note}`)) + '\n- Guardar cada barrido como `lut_roland_aira_<bloque>.json` y anadir su `.h` a `OfficialLutModels.h`.\n- Regenerar: la fila pasa a `cubierto` en cuanto exista modulo con ese moduleId.',
    '### AIRA-3 DSP nuevo\n\n' + bulletize(by('dsp').map((row) => `${row.id} (${row.name}): ${row.note}`)) + '\n- Crear `specs/modules/<id>.module.json` con los controles del contrato y su test de humo DSP.',
    '### AIRA-4 Unidades y paridad SysEx\n\n' + bulletize(units.map((unit) => `${unit.name} (${unit.slug}): ${unit.status}, ${unit.note}`)) + '\n- Cerrar los 6 GRF por unidad y el protocolo RQ1/DT1 antes de marcar la unidad como completa.',
    '## Regenerar\n\n```bash\nnode scripts/audit_aira_contracts.mjs\nnode --test scripts/audit_aira_contracts.test.mjs\ngit diff --check -- scripts docs\n```',
  ];
  return blocks.join('\n\n') + '\n';
}
export function checkHygiene(text) {
  const issues = [];
  if (text.charCodeAt(0) === 0xfeff) issues.push('BOM');
  if (text.includes('\r')) issues.push('CRLF');
  if (/\p{Extended_Pictographic}/u.test(text)) issues.push('emoji');
  if (/[ \t]+$/m.test(text)) issues.push('espacios finales');
  return text.endsWith('\n') ? issues : [...issues, 'salto final'];
}
function main() {
  const report = auditAira();
  const markdown = renderMarkdown(report);
  const issues = checkHygiene(markdown);
  if (issues.length) return console.error(`higiene: ${issues.join(', ')}`), (process.exitCode = 1);
  fs.mkdirSync(path.dirname(DEFAULT_PATHS.outFile), { recursive: true });
  fs.writeFileSync(DEFAULT_PATHS.outFile, markdown, 'utf8');
  const { summary, rows, units } = report;
  console.log(`submodulos ${rows.length} (cubierto ${summary.byStatus.cubierto}, listo ${summary.byStatus.listo}, medicion ${summary.byStatus.medicion}, dsp ${summary.byStatus.dsp})`);
  console.log(`unidades ${units.length}, LUTs ${summary.luts}, catalogo ${summary.catalog}`);
  console.log(`escrito ${path.relative(ROOT, DEFAULT_PATHS.outFile)}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
