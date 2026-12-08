/** Curvas MSEG puras: nodos 0..1 ordenados, curvatura Bézier por segmento, tabla DSP. */

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, fallback = 0) => Number.isFinite(Number(v)) ? Number(v) : fallback;

export function normalizeMsegNodes(nodes) {
  const raw = Array.isArray(nodes) ? nodes : [];
  const list = raw.map((node) => ({
    x: clamp(num(node?.x), 0, 1),
    y: clamp(num(node?.y), 0, 1),
    tension: clamp(num(node?.tension), -1, 1),
  })).sort((a, b) => a.x - b.x);
  if (list.length === 0) return [{ x: 0, y: 0, tension: 0 }, { x: 1, y: 0, tension: 0 }];
  if (list.length === 1) {
    const only = list[0];
    return [{ ...only, x: 0 }, { ...only, x: 1 }];
  }
  list[0].x = 0; list[list.length - 1].x = 1;
  return list;
}

export function evaluateMseg(nodes, phase01 = 0) {
  const list = normalizeMsegNodes(nodes);
  const phase = clamp(num(phase01), 0, 1);
  if (phase <= 0) return list[0].y;
  if (phase >= 1) return list[list.length - 1].y;
  let index = list.length - 2;
  for (let i = 0; i < list.length - 1; i += 1) {
    if (list[i].x <= phase && phase < list[i + 1].x) { index = i; break; }
  }
  const left = list[index], right = list[index + 1];
  const span = right.x - left.x;
  if (span <= 0) return right.y;
  const t = clamp((phase - left.x) / span, 0, 1);
  const midY = (left.y + right.y) / 2;
  const controlY = clamp(midY + clamp(num(left.tension), -1, 1) * 0.5, 0, 1); // Bézier cuadratica
  const u = 1 - t;
  const value = u * u * left.y + 2 * u * t * controlY + t * t * right.y;
  return clamp(value, 0, 1);
}

export function sampleMsegTable(nodes, size = 128) {
  const n = Math.max(1, Math.floor(num(size, 128)) || 1);
  const table = new Float32Array(n);
  for (let i = 0; i < n; i += 1) table[i] = evaluateMseg(nodes, n === 1 ? 0 : i / (n - 1));
  return table;
}
