/** Osciloscopio dual + Lissajous X/Y: renderizado Canvas puro, sin audio ni DSP. */

const sampleAt = (samples, i) => Number.isFinite(Number(samples?.[i])) ? Number(samples[i]) : 0;

export function findRisingTriggerIndex(samples, threshold = 0, hysteresis = 0.02) {
  const n = samples?.length ?? 0;
  if (n < 2) return 0;
  const level = Number.isFinite(Number(threshold)) ? Number(threshold) : 0;
  const h = Number.isFinite(Number(hysteresis)) ? Math.abs(Number(hysteresis)) : 0;
  const lower = level - h, upper = level + h;
  let armed = sampleAt(samples, 0) < lower;
  for (let i = 1; i < n; i += 1) {
    const cur = sampleAt(samples, i);
    if (cur < lower) armed = true; // flanco bajo arma el disparo
    if (armed && cur >= upper) return i; // ...y el flanco alto estable lo confirma
  }
  return 0;
}

function grid(ctx, width, height) {
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = 'currentColor'; ctx.lineWidth = 1;
  const cols = 8, rows = 8;
  for (let i = 0; i <= cols; i += 1) {
    const x = (i / cols) * width;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
  }
  for (let i = 0; i <= rows; i += 1) {
    const y = (i / rows) * height;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
  }
  const cx = width / 2, cy = height / 2;
  ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, height); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(width, cy); ctx.stroke();
}

export function drawDualScope(ctx, { chA = [], chB = [], width = 0, height = 0, mode = 'dual', trigger = true, gain = 1 } = {}) {
  if (!ctx || !(width > 0) || !(height > 0)) return;
  grid(ctx, width, height);
  const a = chA ?? [], b = chB ?? [];
  const amount = Number.isFinite(Number(gain)) ? Number(gain) : 1;
  ctx.strokeStyle = 'currentColor'; ctx.lineWidth = 1.25;
  if (mode === 'xy') {
    const n = Math.min(a.length ?? 0, b.length ?? 0);
    if (!n) return;
    const cx = width / 2, cy = height / 2;
    ctx.beginPath();
    for (let i = 0; i < n; i += 1) {
      const x = cx + sampleAt(a, i) * amount * (width / 2);
      const y = cy - sampleAt(b, i) * amount * (height / 2);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke(); return;
  }
  const total = Math.max(a.length ?? 0, b.length ?? 0);
  if (!total) return;
  const start = trigger ? findRisingTriggerIndex(a) : 0;
  const count = Math.max(1, total - start);
  const trace = (samples) => {
    ctx.beginPath();
    for (let i = 0; i < count; i += 1) {
      const x = count === 1 ? width / 2 : (i / (count - 1)) * width;
      const y = height / 2 - sampleAt(samples, start + i) * amount * (height / 2);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };
  trace(a); trace(b); // chB comparte exactamente el indice de trigger de chA
}
