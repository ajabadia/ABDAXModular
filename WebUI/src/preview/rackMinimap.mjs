/* Minimapa del rack: copia proporcional de las filas 3U y de los bloques de cada modulo, con el
   rectangulo visible del stage encima. Clic o arrastre dentro centra esa zona usando el pan de
   rackZoom, que es quien mueve #rack-mount. El estado abierto/cerrado se recuerda en localStorage. */

import { t } from '../i18n/abdmI18n.mjs';

export const MINIMAP_STORAGE_KEY = 'abdm.minimapOpen';
const MAX_WIDTH = 220;
const MAX_HEIGHT = 148;
const CHASSIS = '.module-chassis[data-instance-id]';
const ROW = '.rack-row-3u';

/** Tamano del contenido (px sin escalar) que ocupa el mueble. */
export const contentRectOf = (mountRect, zoom = 1) => {
  const z = Number(zoom) || 1;
  return { width: Math.max(1, mountRect.width / z), height: Math.max(1, mountRect.height / z) };
};

/** Parte visible del mueble dentro del stage, en coordenadas de contenido; `null` si no se ve. */
export const visibleRectOf = (mountRect, stageRect, zoom = 1) => {
  const z = Number(zoom) || 1;
  const left = Math.max(stageRect.left, mountRect.left);
  const top = Math.max(stageRect.top, mountRect.top);
  const right = Math.min(stageRect.right, mountRect.right);
  const bottom = Math.min(stageRect.bottom, mountRect.bottom);
  if (right <= left || bottom <= top) return null;
  return {
    left: (left - mountRect.left) / z, top: (top - mountRect.top) / z,
    right: (right - mountRect.left) / z, bottom: (bottom - mountRect.top) / z,
  };
};

const readOpen = () => {
  try { return localStorage.getItem(MINIMAP_STORAGE_KEY) === '1'; } catch { return false; }
};
const writeOpen = (open) => {
  try { localStorage.setItem(MINIMAP_STORAGE_KEY, open ? '1' : '0'); } catch { /* ignore */ }
};

const percentBox = (box, content) => ({
  left: `${(box.left / content.width) * 100}%`,
  top: `${(box.top / content.height) * 100}%`,
  width: `${((box.right - box.left) / content.width) * 100}%`,
  height: `${((box.bottom - box.top) / content.height) * 100}%`,
});

export function mountRackMinimap({ mountEl, stageEl, zoomCtl } = {}) {
  if (!mountEl || !stageEl || typeof document === 'undefined') return null;

  const root = document.createElement('div');
  root.className = 'rack-minimap';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', t('rack.minimapAria'));
  root.hidden = !readOpen();
  const frame = document.createElement('div');
  frame.className = 'rack-minimap__frame';
  root.append(frame);
  document.body.append(root);

  let lastKey = '';
  const refresh = () => {
    const stageRect = stageEl.getBoundingClientRect();
    root.style.top = `${Math.round(stageRect.top + 8)}px`;
    root.style.right = `${Math.round(window.innerWidth - stageRect.right + 8)}px`;
    if (root.hidden) return;
    const zoom = zoomCtl?.zoom?.() ?? 1;
    const mountRect = mountEl.getBoundingClientRect();
    const rows = [...mountEl.querySelectorAll(ROW)];
    const chassis = [...mountEl.querySelectorAll(CHASSIS)];
    // syncUi entra aqui en cada frame de un knob: si el layout y el encuadre no cambiaron, no se repinta.
    const rectKey = (r) => [r.left, r.top, r.width, r.height].map(Math.round).join();
    const key = [zoom, rectKey(mountRect), rectKey(stageRect), rows.length, chassis.map((el) => el.dataset.instanceId).join()].join('|');
    if (key === lastKey) return;
    lastKey = key;
    const content = contentRectOf(mountRect, zoom);
    const scale = Math.min(MAX_WIDTH / content.width, MAX_HEIGHT / content.height, 1);
    frame.style.width = `${Math.round(content.width * scale)}px`;
    frame.style.height = `${Math.round(content.height * scale)}px`;
    const relative = (rect) => ({
      left: (rect.left - mountRect.left) / zoom, top: (rect.top - mountRect.top) / zoom,
      right: (rect.right - mountRect.left) / zoom, bottom: (rect.bottom - mountRect.top) / zoom,
    });
    const nodes = [];
    for (const rowEl of rows) {
      const node = document.createElement('div');
      node.className = 'rack-minimap__row';
      Object.assign(node.style, percentBox(relative(rowEl.getBoundingClientRect()), content));
      nodes.push(node);
    }
    for (const chassisEl of chassis) {
      const node = document.createElement('div');
      node.className = 'rack-minimap__module';
      node.dataset.instanceId = chassisEl.dataset.instanceId;
      Object.assign(node.style, percentBox(relative(chassisEl.getBoundingClientRect()), content));
      nodes.push(node);
    }
    const visible = visibleRectOf(mountRect, stageRect, zoom);
    if (visible) {
      const viewport = document.createElement('div');
      viewport.className = 'rack-minimap__viewport';
      Object.assign(viewport.style, percentBox(visible, content));
      nodes.push(viewport);
    }
    frame.replaceChildren(...nodes);
  };

  // Clic o arrastre: el punto pulsado del minimapa pasa al centro del stage via pan del rack.
  let dragging = false;
  const centerOn = (clientX, clientY) => {
    const frameRect = frame.getBoundingClientRect();
    const mountRect = mountEl.getBoundingClientRect();
    if (!frameRect.width || !frameRect.height) return;
    const stageRect = stageEl.getBoundingClientRect();
    zoomCtl?.panBy?.(
      stageRect.left + stageRect.width / 2 - (mountRect.left + ((clientX - frameRect.left) / frameRect.width) * mountRect.width),
      stageRect.top + stageRect.height / 2 - (mountRect.top + ((clientY - frameRect.top) / frameRect.height) * mountRect.height),
    );
    refresh();
  };

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    frame.setPointerCapture?.(e.pointerId);
    centerOn(e.clientX, e.clientY);
  };
  const onPointerMove = (e) => { if (dragging) centerOn(e.clientX, e.clientY); };
  const onPointerUp = () => { dragging = false; };

  frame.addEventListener('pointerdown', onPointerDown);
  frame.addEventListener('pointermove', onPointerMove);
  frame.addEventListener('pointerup', onPointerUp);
  frame.addEventListener('pointercancel', onPointerUp);
  stageEl.addEventListener('scroll', refresh, { passive: true });
  window.addEventListener('resize', refresh);

  return {
    refresh,
    isOpen: () => !root.hidden,
    toggle(open) {
      root.hidden = open === undefined ? !root.hidden : !open;
      writeOpen(!root.hidden);
      refresh();
      return !root.hidden;
    },
    destroy() {
      frame.removeEventListener('pointerdown', onPointerDown);
      frame.removeEventListener('pointermove', onPointerMove);
      frame.removeEventListener('pointerup', onPointerUp);
      frame.removeEventListener('pointercancel', onPointerUp);
      stageEl.removeEventListener('scroll', refresh);
      window.removeEventListener('resize', refresh);
      root.remove();
    },
  };
}
