import { bindModuleContextMenu } from '../ui/moduleContextMenu.mjs';

export function reorderModules(modules, fromId, toId, insertAfter = false) {
  if (!Array.isArray(modules) || !fromId || !toId || fromId === toId) return modules ? [...modules] : [];
  const lockedSlots = modules.map((m, i) => (m.locked ? [i, m] : null)).filter(Boolean);
  const next = modules.filter((m) => !m.locked);
  const fromIdx = next.findIndex((m) => m.instanceId === fromId);
  if (fromIdx < 0) return [...modules];
  const [moved] = next.splice(fromIdx, 1);
  const toIdx = next.findIndex((m) => m.instanceId === toId);
  if (toIdx < 0) return [...modules];
  next.splice(insertAfter ? toIdx + 1 : toIdx, 0, moved);
  for (const [idx, item] of lockedSlots) next.splice(idx, 0, item);
  return next;
}

const syncCablesDuringMs = (rowsWrap, ms = 290) => {
  const mgr = rowsWrap.closest('#rack-mount')?.__abdmCableManager;
  if (!mgr) return;
  const end = performance.now() + ms;
  const step = () => {
    mgr.render();
    if (performance.now() < end) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};

export function attachHeaderReorderDrag({ rowsWrap, onReorder, onTogglePin, onToggleLock } = {}) {
  if (!rowsWrap) return () => {};
  let drag = null;

  const clearDropMarks = () => {
    for (const el of rowsWrap.querySelectorAll('.module-chassis')) {
      el.removeAttribute('data-drag-source');
      el.removeAttribute('data-drop-side');
    }
  };

  const resolveDropTarget = (x, y) => {
    const elAt = document.elementFromPoint(x, y);
    const rowEl = elAt?.closest?.('.rack-row-3u');
    const allRows = [...rowsWrap.querySelectorAll('.rack-row-3u')];
    const rowIdx = rowEl ? allRows.indexOf(rowEl) : -1;
    let hit = elAt?.closest?.('.module-chassis');
    let insertAfter = false;
    if (hit && rowsWrap.contains(hit)) {
      const rect = hit.getBoundingClientRect();
      insertAfter = x > rect.left + rect.width * 0.5;
    } else if (rowEl) {
      const rowMods = [...rowEl.querySelectorAll('.module-chassis')].filter((m) => m.getAttribute('data-instance-id') !== drag?.fromId);
      hit = rowMods[rowMods.length - 1] || null;
      insertAfter = true;
    }
    if (!hit || !rowsWrap.contains(hit)) return null;
    const toId = hit.getAttribute('data-instance-id');
    if (!toId || toId === drag?.fromId) return null;
    const hitRow = hit.closest('.rack-row-3u');
    return { el: hit, toId, insertAfter, rowIdx: hitRow ? allRows.indexOf(hitRow) : rowIdx };
  };

  const onPointerDown = (e) => {
    if (e.button !== 0 || e.target?.closest?.('.mod-header__remove,[data-jack-id],[data-param-id],button,input,canvas,svg')) return;
    const chassis = e.target?.closest?.('.module-chassis');
    if (!chassis || chassis.dataset.locked === 'true') return;
    const inHeader = Boolean(e.target?.closest?.('.mod-header'));
    const inTopZone = (e.clientY - chassis.getBoundingClientRect().top) < 46;
    if (!inHeader && !inTopZone) return;
    const fromId = chassis.getAttribute('data-instance-id');
    if (!fromId) return;
    drag = { fromId, chassis, startX: e.clientX, startY: e.clientY, active: false, drop: null };
  };

  const onPointerMove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    if (!drag.active) {
      if (Math.hypot(dx, e.clientY - drag.startY) < 6) return;
      drag.active = true;
      drag.chassis.setAttribute('data-drag-source', 'true');
      drag.chassis.style.pointerEvents = 'none';
      drag.chassis.style.zIndex = '40';
      drag.chassis.style.boxShadow = '0 18px 34px var(--mod-shadow-color)';
    }
    e.preventDefault();
    drag.chassis.style.transform = `translate(${Math.round(dx)}px, -10px) scale(1.03)`;
    rowsWrap.closest('#rack-mount')?.__abdmCableManager?.render();
    const drop = resolveDropTarget(e.clientX, e.clientY);
    for (const el of rowsWrap.querySelectorAll('.module-chassis[data-drop-side]')) el.removeAttribute('data-drop-side');
    if (drop) drop.el.setAttribute('data-drop-side', drop.insertAfter ? 'after' : 'before');
    drag.drop = drop;
  };

  const onPointerUp = () => {
    if (!drag) return;
    const { active, fromId, drop, chassis } = drag;
    drag = null;
    chassis.style.pointerEvents = '';
    chassis.style.transform = '';
    chassis.style.zIndex = '';
    chassis.style.boxShadow = '';
    clearDropMarks();
    if (active && drop) {
      const prevLeft = new Map([...rowsWrap.querySelectorAll('.module-chassis[data-instance-id]')].map((el) => [el.dataset.instanceId, el.getBoundingClientRect().left]));
      onReorder?.(fromId, drop.toId, drop.insertAfter, drop.rowIdx);
      requestAnimationFrame(() => {
        for (const el of rowsWrap.querySelectorAll('.module-chassis[data-instance-id]')) {
          const oldX = prevLeft.get(el.dataset.instanceId);
          if (oldX === undefined) continue;
          const dx = oldX - el.getBoundingClientRect().left;
          if (Math.abs(dx) < 1) continue;
          el.style.transition = 'none';
          el.style.transform = `translateX(${Math.round(dx)}px)`;
          requestAnimationFrame(() => {
            el.style.transition = 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)';
            el.style.transform = '';
          });
        }
        syncCablesDuringMs(rowsWrap, 290);
      });
    } else if (active) {
      rowsWrap.closest('#rack-mount')?.__abdmCableManager?.render();
    }
  };

  rowsWrap.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  const unbindCtx = bindModuleContextMenu({ rowsWrap, onReorder, onTogglePin, onToggleLock });

  return () => {
    rowsWrap.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    unbindCtx();
    clearDropMarks();
  };
}
