/* Seleccion multiple del rack: marquee desde un hueco vacio, Shift+clic alterna modulos (cabecera)
   y cables (trazo), y Delete/Backspace borra el lote -modulos y cables- en una sola entrada de
   historial. Los puntos de los cables se muestrean una vez al abrir el marquee: durante el arrastre
   no se mueven, y remuestrear en cada pointermove reasignaba miles de puntos por segundo.
   Ctrl+D no se registra aqui: `app.mjs` lo enruta. */

const CHASSIS = '.module-chassis[data-instance-id]';
const CABLE = '.cable-path[data-cable-id]';
// Todo lo interactivo del mueble vive dentro de un chasis, que ya corta el marquee antes.
const IGNORE = 'button,input,select,textarea';
const EDITABLE = 'input, textarea, select, [contenteditable="true"], .monaco-editor';
const DRAG_THRESHOLD = 4;

/** Rect normalizado a partir de dos esquinas (px de cliente en ambos casos). */
export const normalizeRect = (x0, y0, x1, y1) => ({
  left: Math.min(x0, x1), top: Math.min(y0, y1), right: Math.max(x0, x1), bottom: Math.max(y0, y1),
});

export const rectsIntersect = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** Ids de los rectangulos que tocan la caja de seleccion. */
export const idsInRect = (rects = [], box) => rects.filter((rect) => rectsIntersect(rect, box)).map((rect) => rect.id);

export const toggleId = (ids = [], id) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]);

/** Punto dentro de la caja; los bordes cuentan para que una caja de area cero siga tocando. */
export const pointInRect = (point, box) => point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;

/** Recorte de Liang-Barsky: un tramo de cable toca la caja aunque sus extremos queden fuera. */
export const segmentHitsRect = (a, b, box) => {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const edges = [[-dx, a.x - box.left], [dx, box.right - a.x], [-dy, a.y - box.top], [dy, box.bottom - a.y]];
  for (const [p, q] of edges) {
    if (p === 0) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return true;
};

/** Ids de los cables cuya polilinea muestreada cruza la caja. */
export const cableIdsInRect = (samples = [], box) => (samples ?? [])
  .filter(({ points = [] }) => points.some((p) => pointInRect(p, box)) || points.slice(1).some((p, i) => segmentHitsRect(points[i], p, box)))
  .map((sample) => sample.id);

export function mountRackSelection({ mountEl, getModules, getCables, getCableSamples, onDelete, onSelectionChange } = {}) {
  if (!mountEl || typeof document === 'undefined') return null;
  const selected = new Set();
  const selectedCables = new Set();
  let box = null;

  const overlay = document.createElement('div');
  overlay.className = 'rack-marquee';
  overlay.hidden = true;
  document.body.append(overlay);

  const chassisOf = () => [...mountEl.querySelectorAll(CHASSIS)];
  const cablePathsOf = () => [...mountEl.querySelectorAll(CABLE)];

  let notified = '';
  const apply = () => {
    for (const el of chassisOf()) {
      if (selected.has(el.dataset.instanceId)) el.setAttribute('data-selected', 'true');
      else el.removeAttribute('data-selected');
    }
    for (const path of cablePathsOf()) {
      if (selectedCables.has(path.getAttribute('data-cable-id'))) path.setAttribute('data-rack-selected', 'true');
      else path.removeAttribute('data-rack-selected');
    }
    // El marquee repinta en cada pointermove: solo se avisa cuando el contenido cambia de verdad.
    const key = `${[...selected].join()}|${[...selectedCables].join()}`;
    if (key === notified) return;
    notified = key;
    onSelectionChange?.({ modules: [...selected], cables: [...selectedCables] });
  };

  // Escribe ambas selecciones y repinta una sola vez: el marquee pasa por aqui en cada pointermove.
  const write = (modules = [], cables = []) => {
    selected.clear();
    for (const id of modules) selected.add(id);
    selectedCables.clear();
    for (const id of cables) selectedCables.add(id);
    apply();
  };
  const setSelection = (ids = []) => write(ids, [...selectedCables]);
  const setCables = (ids = []) => write([...selected], ids);

  const rectsOf = () => chassisOf().map((el) => {
    const rect = el.getBoundingClientRect();
    return { id: el.dataset.instanceId, left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
  });

  // Los puntos de cable viven en px del rack (svg ya escalado): la caja de cliente se traslada.
  const cableHits = (rect, samples) => {
    const host = mountEl.getBoundingClientRect();
    const local = { left: rect.left - host.left, top: rect.top - host.top, right: rect.right - host.left, bottom: rect.bottom - host.top };
    return cableIdsInRect(samples, local);
  };

  const paintBox = (rect) => {
    overlay.hidden = false;
    overlay.style.left = `${rect.left}px`;
    overlay.style.top = `${rect.top}px`;
    overlay.style.width = `${rect.right - rect.left}px`;
    overlay.style.height = `${rect.bottom - rect.top}px`;
  };

  const onPointerDown = (e) => {
    if (e.button !== 0 || !e.target?.closest?.('.rack-rows')) return;
    if (e.target.closest(IGNORE) || e.target.closest(CHASSIS)) return;
    box = {
      x: e.clientX, y: e.clientY, moved: false, additive: e.shiftKey,
      base: new Set(selected), cableBase: new Set(selectedCables), cableSamples: getCableSamples?.() ?? [],
    };
  };

  const onPointerMove = (e) => {
    if (!box) return;
    if (!box.moved && Math.hypot(e.clientX - box.x, e.clientY - box.y) < DRAG_THRESHOLD) return;
    box.moved = true;
    const rect = normalizeRect(box.x, box.y, e.clientX, e.clientY);
    paintBox(rect);
    const hits = idsInRect(rectsOf(), rect);
    const cableIds = cableHits(rect, box.cableSamples);
    write(
      box.additive ? [...box.base, ...hits] : hits,
      box.additive ? [...box.cableBase, ...cableIds] : cableIds,
    );
  };

  const onPointerUp = () => {
    if (!box) return;
    const clicked = !box.moved;
    box = null;
    overlay.hidden = true;
    if (clicked) write([], []);
  };

  // Clic en un cable: lo selecciona solo; con Shift alterna. El clic en cabecera alterna modulos.
  const onClick = (e) => {
    const cableId = e.target?.closest?.(CABLE)?.getAttribute?.('data-cable-id');
    if (cableId) {
      if (e.shiftKey) setCables(toggleId([...selectedCables], cableId));
      else write([], [cableId]);
      return;
    }
    if (!e.shiftKey) return;
    const id = e.target?.closest?.('.mod-header')?.closest?.(CHASSIS)?.dataset?.instanceId;
    if (!id) return;
    e.preventDefault();
    e.stopPropagation();
    setSelection(toggleId([...selected], id));
  };

  const onKeyDown = (e) => {
    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    if (e.target?.closest?.(EDITABLE) || (!selected.size && !selectedCables.size)) return;
    e.preventDefault();
    e.stopPropagation();
    onDelete?.({ modules: [...selected], cables: [...selectedCables] });
  };

  mountEl.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  mountEl.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKeyDown);

  return {
    ids: () => [...selected],
    cableIds: () => [...selectedCables],
    setSelection,
    setCables,
    /** Descarta ids que ya no existen y repinta (buildRows y el render de cables recrean el DOM). */
    refresh() {
      const knownModules = new Set((getModules?.() ?? []).map((m) => m.instanceId));
      const knownCables = new Set((getCables?.() ?? []).map((c) => c.id));
      let dropped = false;
      for (const id of [...selected]) if (!knownModules.has(id)) { selected.delete(id); dropped = true; }
      for (const id of [...selectedCables]) if (!knownCables.has(id)) { selectedCables.delete(id); dropped = true; }
      if (dropped || selected.size || selectedCables.size) apply();
    },
    destroy() {
      mountEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      mountEl.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKeyDown);
      overlay.remove();
    },
  };
}
