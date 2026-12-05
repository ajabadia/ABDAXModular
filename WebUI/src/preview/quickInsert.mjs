/* Insercion rapida en un hueco del rack: doble clic o clic derecho sobre el espacio libre abren el
   browser de modulos recordando el indice de insercion en allModules (junto al modulo anterior de
   esa fila), para que el modulo elegido aparezca ahi y no siempre al final del rack. */

import { t } from '../i18n/abdmI18n.mjs';

const OCCUPIED = '[data-instance-id],[data-jack-id],[data-cable-id],[data-param-id],.cable-path,button,input,select,textarea';
const CHASSIS = '.module-chassis[data-instance-id]';

/** Indice global de insercion: antes del primer modulo que queda a la derecha del puntero, o tras
    el ultimo de la fila, o tras el ultimo de la fila anterior cuando la fila esta vacia. */
export const resolveInsertIndex = (allModules = [], rowIds = [], beforeIds = [], prevRowIds = []) => {
  const indexOf = (id) => allModules.findIndex((m) => m.instanceId === id);
  if (beforeIds.length) return Math.max(0, indexOf(beforeIds[0]));
  if (rowIds.length) return indexOf(rowIds[rowIds.length - 1]) + 1;
  if (prevRowIds.length) return indexOf(prevRowIds[prevRowIds.length - 1]) + 1;
  return 0;
};

const chassisOf = (rowEl) => [...(rowEl?.querySelectorAll?.(CHASSIS) ?? [])];
const rowIdsOf = (rowEl) => chassisOf(rowEl).map((el) => el.dataset.instanceId);

// Una sola pasada por los chasis de la fila: no hace falta volver a buscarlos por id.
const idsRightOf = (rowEl, clientX) => chassisOf(rowEl)
  .filter((el) => { const rect = el.getBoundingClientRect?.(); return Boolean(rect) && clientX < rect.left + rect.width / 2; })
  .map((el) => el.dataset.instanceId);

/** Indice de insercion para el hueco pulsado, a partir de la fila del evento. */
export const insertIndexAt = (allModules, rowsWrap, rowEl, clientX) => {
  if (!rowEl || !rowsWrap?.querySelectorAll) return allModules.length;
  const rows = [...rowsWrap.querySelectorAll('.rack-row-3u')];
  let prevRowIds = [];
  for (let i = rows.indexOf(rowEl) - 1; i >= 0 && !prevRowIds.length; i -= 1) prevRowIds = rowIdsOf(rows[i]);
  return resolveInsertIndex(allModules, rowIdsOf(rowEl), idsRightOf(rowEl, clientX), prevRowIds);
};

const showInsertMenu = (x, y, onPick) => {
  const menu = document.createElement('div');
  menu.className = 'abdm-ctx-menu';
  menu.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:9999;min-width:180px;padding:4px;border-radius:6px;background:var(--mod-panel,var(--wf-surface));border:1px solid var(--mod-border,var(--wf-border));box-shadow:0 8px 24px var(--mod-shadow-color);font-size:12px;color:var(--mod-text);`;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = t('ctx.addModuleHere');
  btn.style.cssText = 'display:block;width:100%;text-align:left;padding:6px 8px;border:0;background:transparent;color:inherit;border-radius:4px;cursor:pointer;';
  btn.addEventListener('mouseenter', () => { btn.style.background = 'var(--wf-hover,rgba(255,255,255,0.08))'; });
  btn.addEventListener('mouseleave', () => { btn.style.background = 'transparent'; });
  btn.addEventListener('click', () => onPick());
  menu.append(btn);
  document.body.append(menu);
  return menu;
};

/** Engancha doble clic y clic derecho en el hueco vacio; `onInsertAt(indice)` abre el browser. */
export function bindQuickInsert({ rowsWrap, getModules, onInsertAt } = {}) {
  if (!rowsWrap) return () => {};
  let menu = null;

  const closeMenu = () => {
    menu?.remove();
    menu = null;
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('keydown', onKey);
  };
  const onOutside = (e) => { if (menu && !menu.contains(e.target)) closeMenu(); };
  const onKey = (e) => { if (e.key === 'Escape') closeMenu(); };

  const slotAt = (e) => {
    if ((e.button ?? 0) !== 0 || e.target?.closest?.(OCCUPIED)) return null;
    const rowEl = e.target?.closest?.('.rack-row-3u') || null;
    if (!rowEl && !e.target?.closest?.('.rack-rows')) return null;
    return insertIndexAt(getModules?.() ?? [], rowsWrap, rowEl, e.clientX);
  };

  const onDblClick = (e) => {
    const index = slotAt(e);
    if (index == null) return;
    e.preventDefault();
    onInsertAt?.(index);
  };

  const onContextMenu = (e) => {
    const index = slotAt(e);
    if (index == null) return;
    e.preventDefault();
    e.stopPropagation();
    closeMenu();
    menu = showInsertMenu(e.clientX, e.clientY, () => { closeMenu(); onInsertAt?.(index); });
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('keydown', onKey);
  };

  rowsWrap.addEventListener('dblclick', onDblClick);
  rowsWrap.addEventListener('contextmenu', onContextMenu);
  return () => {
    closeMenu();
    rowsWrap.removeEventListener('dblclick', onDblClick);
    rowsWrap.removeEventListener('contextmenu', onContextMenu);
  };
}
