/** Controles manuales: XY Pad canvas + botones Push/Latch; listos para enlazar CV luego. */

const clamp01 = (value) => {
  const raw = Number(value); if (raw === Infinity) return 1; if (raw === -Infinity) return 0;
  const n = Number.isFinite(raw) ? raw : 0; return Math.min(1, Math.max(0, n));
};

export function clampXy(x, y) { return { x: clamp01(x), y: clamp01(y) }; }

const safeSetCapture = (el, id) => { try { el.setPointerCapture?.(id); } catch { /* evento sintetico o puntero inactivo */ } };
const safeReleaseCapture = (el, id) => { try { el.releasePointerCapture?.(id); } catch { /* ya liberado */ } };

export function createXyPad({ x = 0.5, y = 0.5, width = 120, height = 96, onChange } = {}) {
  const w = Math.max(1, Math.floor(Number(width) || 120));
  const h = Math.max(1, Math.floor(Number(height) || 96));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h; canvas.style.touchAction = 'none'; canvas.style.display = 'block'; canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'XY Pad');
  let state = clampXy(x, y); let dragging = false;

  const render = () => {
    const ctx = canvas.getContext?.('2d'); if (!ctx) return;
    ctx.clearRect(0, 0, w, h); ctx.strokeStyle = 'currentColor'; ctx.fillStyle = 'currentColor'; ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) { const gx = (i / 4) * w; ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
    for (let i = 1; i < 3; i += 1) { const gy = (i / 3) * h; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
    const cx = state.x * w, cy = state.y * h;
    ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(w, cy); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
  };
  const emit = (next) => { state = clampXy(next.x, next.y); render(); onChange?.({ ...state }); };
  const point = (event) => {
    const r = canvas.getBoundingClientRect(); const rw = r.width || w, rh = r.height || h;
    return clampXy(((event.clientX ?? r.left) - r.left) / rw, ((event.clientY ?? r.top) - r.top) / rh);
  };
  canvas.addEventListener('pointerdown', (event) => { event.preventDefault?.(); dragging = true; safeSetCapture(canvas, event.pointerId); emit(point(event)); });
  canvas.addEventListener('pointermove', (event) => { if (!dragging) return; event.preventDefault?.(); emit(point(event)); });
  canvas.addEventListener('pointerup', (event) => { dragging = false; safeReleaseCapture(canvas, event.pointerId); });
  canvas.addEventListener('pointercancel', (event) => { dragging = false; safeReleaseCapture(canvas, event.pointerId); });
  render(); return canvas;
}

export function createPushLatchButton({ label = 'TRIG', latch = false, active = false, onChange } = {}) {
  const button = document.createElement('button'); button.type = 'button'; button.textContent = label; button.className = 'push-latch-button';
  let on = Boolean(active);
  const render = () => { button.setAttribute('aria-pressed', String(on)); button.toggleAttribute?.('data-active', on); };
  const set = (value) => { on = value === 1; render(); onChange?.(on ? 1 : 0); };
  if (latch) button.addEventListener('click', () => set(on ? 0 : 1));
  else {
    button.addEventListener('pointerdown', (event) => { event.preventDefault?.(); safeSetCapture(button, event.pointerId); set(1); });
    button.addEventListener('pointerup', (event) => { set(0); safeReleaseCapture(button, event.pointerId); });
    button.addEventListener('pointercancel', (event) => { set(0); safeReleaseCapture(button, event.pointerId); });
  }
  render(); return button;
}
