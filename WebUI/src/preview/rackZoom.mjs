/* Zoom y panning del rack: transforma #rack-mount (escala + traslacion) con origen arriba a la
   izquierda, de modo que los rects que ya usan cables, jacks, arrastres e hit-tests siguen en el
   mismo espacio que el SVG (el viewBox se recalcula con el tamano escalado). El zoom se ancla al
   puntero para que el punto bajo el cursor no se escape. */

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 1.5;
export const ZOOM_STEP = 0.1;

export const clampZoom = (value) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number(value) || 1));
export const nextZoom = (value, delta) => Math.round(clampZoom((Number(value) || 1) + delta) * 100) / 100;
export const formatZoom = (value) => `${Math.round(clampZoom(value) * 100)}%`;

const EDITABLE = 'input, textarea, select, [contenteditable="true"], .monaco-editor';

export function mountRackZoom({ mountEl, onChange } = {}) {
  const state = { zoom: 1, x: 0, y: 0 };
  mountEl.style.transformOrigin = '0 0';

  const apply = (announce = true) => {
    mountEl.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.zoom})`;
    if (announce) onChange?.(state.zoom);
  };

  // Mantiene bajo el puntero el mismo punto del contenido al cambiar la escala.
  const anchorTo = (z2, clientX, clientY) => {
    const rect = mountEl.getBoundingClientRect();
    const contentX = (clientX - rect.left) / state.zoom;
    const contentY = (clientY - rect.top) / state.zoom;
    const originX = rect.left - state.x;
    const originY = rect.top - state.y;
    state.zoom = z2;
    state.x = clientX - z2 * contentX - originX;
    state.y = clientY - z2 * contentY - originY;
    apply();
  };

  const zoomBy = (delta, clientX, clientY) => {
    const z2 = nextZoom(state.zoom, delta);
    if (z2 === state.zoom) return state.zoom;
    if (Number.isFinite(clientX) && Number.isFinite(clientY)) anchorTo(z2, clientX, clientY);
    else { state.zoom = z2; apply(); }
    return state.zoom;
  };

  const panBy = (dx, dy) => {
    state.x += dx;
    state.y += dy;
    apply(false);
  };

  const reset = () => {
    state.zoom = 1;
    state.x = 0;
    state.y = 0;
    apply();
  };

  let spaceHeld = false;
  let pan = null;

  const onWheel = (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    zoomBy(e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP, e.clientX, e.clientY);
  };

  const onDown = (e) => {
    if (!(e.button === 1 || (spaceHeld && e.button === 0))) return;
    e.preventDefault();
    e.stopPropagation();
    pan = { x: e.clientX, y: e.clientY };
  };

  const onMove = (e) => {
    if (!pan) return;
    panBy(e.clientX - pan.x, e.clientY - pan.y);
    pan = { x: e.clientX, y: e.clientY };
  };

  const onUp = () => { pan = null; };

  const onKeyDown = (e) => {
    if (e.target?.closest?.(EDITABLE)) return;
    if (e.code === 'Space') { spaceHeld = true; return; }
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.key === '=' || e.key === '+') { e.preventDefault(); zoomBy(ZOOM_STEP); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomBy(-ZOOM_STEP); }
    else if (e.key === '0') { e.preventDefault(); reset(); }
  };

  const onKeyUp = (e) => { if (e.code === 'Space') spaceHeld = false; };

  mountEl.addEventListener('pointerdown', onDown, true);
  mountEl.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);

  return {
    zoom: () => state.zoom,
    label: () => formatZoom(state.zoom),
    reset,
    zoomBy,
    panBy,
    destroy() {
      mountEl.removeEventListener('pointerdown', onDown, true);
      mountEl.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
    },
  };
}
