// Parametros de un objeto Pd al importarlo: numericos por argumento y texto por argumento.
import { PD_MODE_OBJECTS } from './pdTables.mjs';
import { pdFormulaFor } from './pdMathFormulas.mjs';

// Agrupa por texto y cuenta, de mas a menos: el resumen muestra un aviso por tipo, no por objeto.
export const tally = (list) => {
  const counts = new Map();
  for (const item of list) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
};

export const clampParam = (spec, key, val) => {
  const def = spec?.params?.[key];
  if (!def || !Number.isFinite(val)) return undefined;
  return Math.min(def.max, Math.max(def.min, val));
};

// Parametros de texto: en Pd viajan como argumentos del objeto ([expr~ sin($v1) * 0.5]).
// Los objetos matematicos (sqrt~, min~...) traen su formula fija y se saltan sus argumentos.
export function extractPdTextParams(obj, spec) {
  const names = Object.entries(spec?.params ?? {}).filter(([, param]) => param.type === 'text').map(([name]) => name);
  if (names.length === 0) return {};
  const fixed = pdFormulaFor(obj);
  const raw = (fixed ?? (obj.args ?? []).join(' ')).replace(/\s+/g, ' ').trim();
  if (!raw) return {};
  const out = {};
  for (const name of names) out[name] = raw.slice(0, spec.params[name].maxLength ?? 128);
  return out;
}

export function extractPdParams(obj, spec) {
  const out = {};
  const set = (k, v) => { const c = clampParam(spec, k, v); if (c !== undefined) out[k] = c; };
  const args = (obj.args ?? []).map(Number).filter(Number.isFinite);
  const modeObjects = PD_MODE_OBJECTS[spec.id];
  if (modeObjects) {
    const index = modeObjects.indexOf(obj.type);
    set('mode', index < 0 ? 0 : index);
    if (args.length === 0) return out;
    if (spec.id === 'pole_zero') set('coef', args[0]);
    else { set('coef_re', args[0]); set('coef_im', args[1]); }
    return out;
  }
  if (args.length === 0) return out;
  if (spec.id === 'vco' && args[0] > 0) {
    const semi = 12 * Math.log2(args[0] / 261.625565);
    const coarse = Math.max(-24, Math.min(24, Math.round(semi)));
    set('coarse', coarse);
    set('fine', Math.round((semi - coarse) * 100));
  } else if (spec.id === 'vcf') {
    if (args[0] > 0) set('cutoff', args[0]);
    if (args[1] > 0) set('resonance', Math.min(1, args[1] / 10));
    if (obj.type === 'hip~') set('mode', 2);
    if (obj.type === 'bp~') set('mode', 1);
  } else if (spec.id === 'vca') {
    set('gain', args[0]);
  } else if (spec.id === 'const_cv') {
    set('value', args[0]);
  } else if (spec.id === 'clock_sync' && args[0] > 0) {
    set('bpm', 60000 / args[0]);
  } else if (spec.id === 'gate_delay' && obj.type === 'del') {
    // `del 500` retrasa el bang 500 ms; el pulso de salida no tiene duracion en Pd: corto.
    if (args[0] > 0) set('delay', args[0]);
    set('length', 10);
  }
  return out;
}
