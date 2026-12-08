/** Editor Canvas MSEG: arrastrar nodos, doble clic +/-, rueda o Alt+arrastre para tension. */
import { normalizeMsegNodes, sampleMsegTable } from './msegCurve.mjs';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const copy = (nodes) => nodes.map((n) => ({ ...n }));

export function createMsegEditor({ nodes, width = 180, height = 84, onChange } = {}) {
  const w = Math.max(1, Math.floor(Number(width) || 180));
  const h = Math.max(1, Math.floor(Number(height) || 84));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h; canvas.style.touchAction = 'none'; canvas.style.display = 'block';
  canvas.tabIndex = 0;
  let current = normalizeMsegNodes(nodes ?? [{ x: 0, y: 0, tension: 0 }, { x: 1, y: 1, tension: 0 }]);
  let drag = null;

  const emit = () => { current = normalizeMsegNodes(current); onChange?.(copy(current)); };
  const point = (event) => {
    const r = canvas.getBoundingClientRect();
    const rw = r.width || w, rh = r.height || h;
    return { x: clamp((event.clientX - r.left) / rw, 0, 1), y: 1 - clamp((event.clientY - r.top) / rh, 0, 1) };
  };
  const eventCanvas = (event) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((event.clientX - r.left) / (r.width || w)) * w, y: ((event.clientY - r.top) / (r.height || h)) * h };
  };
  const hitNode = (event) => {
    const p = eventCanvas(event); let best = -1, dist = 8;
    current.forEach((n, i) => { const d = Math.hypot(p.x - n.x * w, p.y - (1 - n.y) * h); if (d < dist) { best = i; dist = d; } });
    return best;
  };
  const render = () => {
    const ctx = canvas.getContext?.('2d'); if (!ctx) return;
    ctx.clearRect(0, 0, w, h); ctx.strokeStyle = 'currentColor'; ctx.fillStyle = 'currentColor'; ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) { const x = (i / 4) * w; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let i = 1; i < 3; i += 1) { const y = (i / 3) * h; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    const table = sampleMsegTable(current, 96); ctx.beginPath();
    table.forEach((v, i) => { const x = (i / (table.length - 1)) * w, y = (1 - v) * h; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }); ctx.stroke();
    current.forEach((n) => { ctx.beginPath(); ctx.arc(n.x * w, (1 - n.y) * h, 3, 0, Math.PI * 2); ctx.fill(); });
  };

  const onPointerDown = (event) => {
    const index = hitNode(event); if (index < 0) return; event.preventDefault();
    canvas.setPointerCapture?.(event.pointerId);
    drag = event.altKey
      ? { kind: 'tension', index, startY: event.clientY, startTension: current[index].tension }
      : { kind: 'move', index };
  };
  const onPointerMove = (event) => {
    if (!drag) return; event.preventDefault(); const index = drag.index;
    if (drag.kind === 'tension') {
      const r = canvas.getBoundingClientRect(); const dy = drag.startY - event.clientY;
      current[index].tension = clamp(drag.startTension + dy / (r.height || h) * 2, -1, 1);
    } else {
      const p = point(event); const last = current.length - 1;
      current[index].y = p.y;
      if (index === 0) current[index].x = 0;
      else if (index === last) current[index].x = 1;
      else current[index].x = clamp(p.x, current[index - 1].x, current[index + 1].x);
    }
    current = normalizeMsegNodes(current); emit(); render();
  };
  const onPointerUp = (event) => { drag = null; canvas.releasePointerCapture?.(event.pointerId); };
  const onDoubleClick = (event) => {
    const index = hitNode(event); const last = current.length - 1;
    if (index > 0 && index < last) current.splice(index, 1);
    else if (index < 0) { const p = point(event); current.push({ ...p, tension: 0 }); }
    else return;
    current = normalizeMsegNodes(current); emit(); render();
  };
  const onWheel = (event) => {
    const index = hitNode(event); if (index < 0) return; event.preventDefault();
    current[index].tension = clamp(current[index].tension + (event.deltaY < 0 ? 0.05 : -0.05), -1, 1); emit(); render();
  };

  canvas.addEventListener('pointerdown', onPointerDown); canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp); canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('dblclick', onDoubleClick); canvas.addEventListener('wheel', onWheel, { passive: false }); render();
  return canvas;
}
