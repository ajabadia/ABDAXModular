// Formulas fijas para los objetos matematicos de Pd que caben en expr_audio (1 o 2 entradas).
// La gramatica de expr_audio no tiene min/max/pow: se escriben con abs, log y exp, sin puertos
// nuevos. `rmstodb~` queda fuera a proposito: sus valores en dB pasan del tope de +-8 del motor.
export const PD_FORMULAS = {
  'sqrt~': 'sqrt($v1)',
  'rsqrt~': '1 / sqrt($v1)',
  'min~': '($v1 + $v2 - abs($v1 - $v2)) / 2',
  'max~': '($v1 + $v2 + abs($v1 - $v2)) / 2',
  'dbtorms~': 'exp($v1 * 0.11512925)',
  sqrt: 'sqrt($v1)',
  dbtorms: 'exp($v1 * 0.11512925)',
  abs: 'abs($v1)',
};

const rhsOf = (obj) => {
  const n = Number(obj?.args?.[0]);
  return Number.isFinite(n) ? (n < 0 ? `(${n})` : String(n)) : '$v2';
};

/** Formula fija de un objeto Pd, o null si el objeto no esta en la tabla. */
export function pdFormulaFor(obj) {
  const t = obj?.type;
  if (t === '+' || t === '-' || t === '*' || t === '/') return `$v1 ${t} ${rhsOf(obj)}`;
  if (t === 'pow~' || t === 'pow') return `exp(log($v1) * ${rhsOf(obj)})`;
  if (t === 'max') return `($v1 + ${rhsOf(obj)} + abs($v1 - ${rhsOf(obj)})) / 2`;
  if (t === 'min') return `($v1 + ${rhsOf(obj)} - abs($v1 - ${rhsOf(obj)})) / 2`;
  if (t === 'clip') {
    const lo = Number(obj?.args?.[0]);
    const hi = Number(obj?.args?.[1]);
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return '$v1';
    const loS = lo < 0 ? `(${lo})` : String(lo);
    const hiS = hi < 0 ? `(${hi})` : String(hi);
    const clampedLo = `(($v1 + ${loS} + abs($v1 - ${loS})) / 2)`;
    return `(${clampedLo} + ${hiS} - abs(${clampedLo} - ${hiS})) / 2`;
  }
  return PD_FORMULAS[t] ?? null;
}
