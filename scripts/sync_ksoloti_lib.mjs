// Sincroniza Source/DSP/Primitives/*.hpp hacia KsolotiLib/abdsynths/dsp_core/ y genera los
// wrappers .axo base, previo lint estatico de portabilidad STM32F429 (docs/18, 18.1). Solo node:*.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateAxo } from './gen_axo_stub.mjs';
import { audioLoopWarnings } from './lib/audio_loop_lint.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SOURCE_DIR = 'Source/DSP/Primitives';
export const OUT_DIR = 'KsolotiLib';
export const LIB_DIR = 'abdsynths';

// Modulos con wrapper .axo propio en abdsynths/: cabecera + manifiesto + clase C++.
export const WRAPPERS = [
  {
    id: 'wavefolder',
    header: 'abd_wavefolder.hpp',
    manifest: 'specs/wave5/wavefolder.module.json',
    className: 'abd::dsp::Wavefolder',
    // Wavefolder::setParamsNormalized(float) solo implementa drive; symmetry/tone/tune quedan
    // en el manifiesto del plugin de escritorio hasta que el nucleo los acepte.
    params: ['drive'],
  },
  {
    id: 'slew_glide',
    header: 'abd_slew.hpp',
    manifest: 'specs/modules/slew_glide.module.json',
    className: 'abd::dsp::SlewLimiter',
  },
];

const FORBIDDEN = [
  { rule: 'double', pattern: /\bdouble\b/g, message: 'double se emula por software en Cortex-M4F (usar float)' },
  { rule: 'std::clamp', pattern: /std::clamp\b/g, message: 'std::clamp no existe en el toolchain embebido' },
  { rule: 'stl', pattern: /<(vector|string|iostream)>/g, message: 'STL no disponible en arm-none-eabi-g++' },
  { rule: 'new', pattern: /\bnew\b/g, message: '0 asignaciones dinamicas en la MCU (docs/18 18.1.3)' },
  { rule: 'malloc', pattern: /\bmalloc\s*\(/g, message: '0 asignaciones dinamicas en la MCU (docs/18 18.1.3)' },
  { rule: 'throw', pattern: /\bthrow\b/g, message: 'excepciones y RTTI deshabilitados en Ksoloti' },
];

// Literal flotante sin sufijo f: con punto decimal o exponente, nunca entero. 0.5f no encaja
// porque el lookahead (?![\\w.]) ve la f final.
const FLOAT_LITERAL =
  /(?<![\w.])(?:\d+\.\d+|\.\d+|\d+\.)(?:[eE][+-]?\d+)?(?![\w.])|(?<![\w.])\d+[eE][+-]?\d+(?![\w.])/g;

/** Lineas sin comentarios de linea ni de bloque; se conservan los saltos para numerar bien. */
function codeOnlyLines(sourceText) {
  const noBlocks = sourceText.replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ' '));
  return noBlocks.split(/\r?\n/).map((line) => line.replace(/\/\/.*$/, ''));
}

/**
 * Lint de una cabecera destinada a abdsynths/dsp_core/: sin double, STL, heap, throw ni literales
 * sin f. Con { audioLoops: true } anade avisos de std::pow/std::floor por muestra.
 */
export function lintEmbeddedHeader(sourceText, filename = '<header>', { audioLoops = false } = {}) {
  if (typeof sourceText !== 'string') throw new TypeError('lintEmbeddedHeader espera el texto de la cabecera');
  const lines = codeOnlyLines(sourceText);
  const errors = [];
  lines.forEach((code, index) => {
    const line = index + 1;
    for (const { rule, pattern, message } of FORBIDDEN) {
      for (const match of code.matchAll(pattern)) errors.push({ line, rule, message, text: match[0] });
    }
    for (const match of code.matchAll(FLOAT_LITERAL)) {
      errors.push({
        line,
        rule: 'float-suffix',
        message: `literal ${match[0]} sin sufijo f (se promociona a double)`,
        text: match[0],
      });
    }
  });
  const warnings = audioLoops ? audioLoopWarnings(lines) : [];
  return { filename, ok: errors.length === 0, errors, warnings };
}

const resolveFromRoot = (target) => (path.isAbsolute(target) ? target : path.join(ROOT, target));

export function listEmbeddedHeaders(sourceDir = SOURCE_DIR) {
  const dir = resolveFromRoot(sourceDir);
  if (!fs.existsSync(dir)) throw new Error(`no existe el directorio de primitivas: ${dir}`);
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.hpp'))
    .sort();
}

function writeIfChanged(dest, content) {
  if (fs.existsSync(dest) && fs.readFileSync(dest, 'utf8') === content) return false;
  fs.writeFileSync(dest, content, 'utf8');
  return true;
}

/** Manifiesto del wrapper con solo los params que el nucleo acepta, en el orden de la llamada. */
function wrapperManifest(wrapper) {
  const manifest = JSON.parse(fs.readFileSync(resolveFromRoot(wrapper.manifest), 'utf8'));
  if (!wrapper.params) return manifest;
  const unknown = wrapper.params.filter((name) => !manifest.params?.[name]);
  if (unknown.length) throw new Error(`${wrapper.id}: params ausentes del manifiesto: ${unknown.join(', ')}`);
  return { ...manifest, params: Object.fromEntries(wrapper.params.map((name) => [name, manifest.params[name]])) };
}

/**
 * Prepara <outDir>/abdsynths/{dsp_core/*.hpp, *.axo}. Con dryRun solo calcula el plan.
 * Si alguna cabecera no pasa el lint no escribe nada y lanza el informe de errores.
 */
export function syncKsolotiLib({ outDir = OUT_DIR, dryRun = false, sourceDir = SOURCE_DIR, audioLoops = false } = {}) {
  const srcDir = resolveFromRoot(sourceDir);
  const libDir = resolveFromRoot(outDir);
  const coreDir = path.join(libDir, LIB_DIR, 'dsp_core');
  const headers = listEmbeddedHeaders(sourceDir).map((name) => ({
    name,
    ...lintEmbeddedHeader(fs.readFileSync(path.join(srcDir, name), 'utf8'), name, { audioLoops }),
  }));

  const failed = headers.filter((header) => !header.ok);
  if (failed.length) {
    const detail = failed
      .map((header) => `${header.filename} -> ${header.errors.map((error) => `L${error.line} ${error.rule}`).join(', ')}`)
      .join('; ');
    throw new Error(`lint de portabilidad fallido, no se sincroniza nada: ${detail}`);
  }

  const axo = WRAPPERS.filter((wrapper) => headers.some((header) => header.name === wrapper.header)).map((wrapper) => ({
    ...wrapper,
    file: path.join(libDir, LIB_DIR, `${wrapper.id}.axo`),
    xml: generateAxo({
      manifest: wrapperManifest(wrapper),
      className: wrapper.className,
      header: path.posix.join('dsp_core', wrapper.header),
    }),
  }));
  const planned = [...headers.map((header) => path.join(coreDir, header.name)), ...axo.map((entry) => entry.file)];
  const report = { dryRun, sourceDir: srcDir, outDir: libDir, coreDir, headers, axo, planned, written: [] };
  if (dryRun) return report;

  fs.mkdirSync(coreDir, { recursive: true });
  for (const header of headers) {
    const dest = path.join(coreDir, header.name);
    if (writeIfChanged(dest, fs.readFileSync(path.join(srcDir, header.name), 'utf8'))) report.written.push(dest);
  }
  for (const entry of axo) {
    if (writeIfChanged(entry.file, entry.xml)) report.written.push(entry.file);
  }
  return report;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const outIndex = args.indexOf('--out');
  const outDir = outIndex !== -1 && args[outIndex + 1] ? args[outIndex + 1] : OUT_DIR;
  const audioLoops = args.includes('--audio-loops');
  try {
    const report = syncKsolotiLib({ outDir, dryRun: args.includes('--dry-run'), audioLoops });
    for (const header of report.headers) console.log(`lint ok ${header.name}`);
    const warned = report.headers.reduce((total, header) => total + header.warnings.length, 0);
    for (const header of report.headers) {
      for (const warning of header.warnings) {
        console.log(`aviso ${header.filename}:L${warning.line} ${warning.rule} - ${warning.message}`);
      }
    }
    for (const dest of report.planned) {
      const state = report.written.includes(dest) ? 'escrito' : report.dryRun ? 'dry-run' : 'sin cambios';
      console.log(`${state} ${path.relative(ROOT, dest)}`);
    }
    const suffix = audioLoops ? ` (${warned} avisos de coste)` : '';
    console.log(`${report.headers.length} cabeceras + ${report.axo.length} .axo -> ${path.join(report.outDir, LIB_DIR)}${suffix}`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
