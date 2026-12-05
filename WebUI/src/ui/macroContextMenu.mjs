import { t, paramLabel } from '../i18n/abdmI18n.mjs';
import { moduleDisplayName } from '../preview/uiFaceplate.mjs';

let activeMenu = null;

export function closeMacroContextMenu() {
  if (!activeMenu) return;
  activeMenu.cleanup?.();
  activeMenu.el.remove();
  activeMenu = null;
}

export function findMacroForParam(macroMap, instanceId, paramId) {
  for (let i = 1; i <= 16; i++) {
    const entry = macroMap?.[`macro_${i}`];
    if (entry?.instanceId === instanceId && entry?.paramId === paramId) return i;
  }
  return 0;
}

export function buildModuleMacroMap(macroMap, instanceId) {
  const out = {};
  for (let i = 1; i <= 16; i++) {
    const entry = macroMap?.[`macro_${i}`];
    if (entry?.instanceId === instanceId && entry?.paramId) out[entry.paramId] = i;
  }
  return out;
}

export function setMacroSlot(macroMap, macroIndex, instanceId, paramId) {
  for (let i = 1; i <= 16; i++) {
    const k = `macro_${i}`;
    if (macroMap[k]?.instanceId === instanceId && macroMap[k]?.paramId === paramId) delete macroMap[k];
  }
  if (macroIndex >= 1 && macroIndex <= 16 && instanceId && paramId) {
    macroMap[`macro_${macroIndex}`] = { instanceId, paramId };
  }
}

export function pruneMacrosForInstance(macroMap, instanceId) {
  const removed = [];
  for (let i = 1; i <= 16; i++) {
    const k = `macro_${i}`;
    if (macroMap?.[k]?.instanceId === instanceId) { delete macroMap[k]; removed.push(i); }
  }
  return removed;
}

export function applyMacroUpdatesToDom({ mountEl, allModules, updates }) {
  for (const u of updates) {
    const inst = allModules.find((m) => m.instanceId === u.instanceId);
    if (inst) inst.params[u.paramId] = u.value;
    for (const ctrl of mountEl?.querySelectorAll?.(`[data-param-id="${u.instanceId}:${u.paramId}"]`) || []) {
      ctrl?._syncExternal?.(u.value);
    }
  }
}

export function createMacroMenuHandler({ macroMap, toNorm, audioCtrl, history, allModules, cableManager, cloneState, buildRows, measureAvail, setNotice, onBeforeOpen }) {
  return ({ inst, spec, paramId, ev }) => {
    onBeforeOpen?.();
    return openMacroContextMenu({
      x: ev.clientX, y: ev.clientY, instanceId: inst.instanceId, moduleLabel: moduleDisplayName(spec),
      paramId, paramLabel: paramLabel(spec.params[paramId]?.label || paramId), macroMap,
      onAssign: (n) => {
        setMacroSlot(macroMap, n, inst.instanceId, paramId);
        const def = spec.params[paramId];
        audioCtrl.assignMacro(n, inst.instanceId, inst.moduleId, paramId, def ? toNorm(def, inst.params[paramId] ?? def.default) : -1);
        history.push(cloneState(allModules, cableManager.cablesArray, macroMap), `macro ${n}`, { nowMs: Date.now() });
        buildRows(measureAvail());
        setNotice(t('macros.assignedToast', { label: paramLabel(spec.params[paramId]?.label || paramId), n }));
      },
      onUnassign: (n) => {
        delete macroMap[`macro_${n}`]; audioCtrl.assignMacro(n, '', '', '', -1);
        history.push(cloneState(allModules, cableManager.cablesArray, macroMap), `unmacro ${n}`, { nowMs: Date.now() });
        buildRows(measureAvail());
        setNotice(t('macros.unassignedToast', { n }));
      },
    });
  };
}

export function openMacroContextMenu({ x, y, instanceId, moduleLabel, paramId, paramLabel, macroMap, onAssign, onUnassign }) {
  closeMacroContextMenu();
  const menu = document.createElement('div');
  menu.className = 'abdm-macro-menu';
  const currentIdx = findMacroForParam(macroMap, instanceId, paramId);

  const head = document.createElement('div');
  head.className = 'abdm-macro-menu__head';
  head.textContent = `${t('macros.menuTitle')}: ${moduleLabel} · ${paramLabel}`;
  menu.append(head);

  const learnTarget = { kind: 'param', id: `${instanceId}:${paramId}` };
  const existingCc = window.__abdmGetMidiBinding?.(learnTarget);
  const learnBtn = document.createElement('button');
  learnBtn.type = 'button';
  learnBtn.className = 'abdm-macro-menu__action';
  learnBtn.textContent = existingCc ? t('macros.midiLearnCurrent', { cc: existingCc.cc }) : t('macros.midiLearn');
  learnBtn.addEventListener('click', () => {
    closeMacroContextMenu();
    window.__abdmArmMidiLearn?.(learnTarget, `${moduleLabel} · ${paramLabel}`);
  });
  menu.append(learnBtn);

  if (existingCc) {
    const unlearnBtn = document.createElement('button');
    unlearnBtn.type = 'button';
    unlearnBtn.className = 'abdm-macro-menu__action';
    unlearnBtn.textContent = t('macros.removeCc', { cc: existingCc.cc });
    unlearnBtn.addEventListener('click', () => {
      closeMacroContextMenu();
      window.__abdmUnlearnMidi?.(learnTarget);
    });
    menu.append(unlearnBtn);
  }

  if (currentIdx > 0) {
    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'abdm-macro-menu__action';
    rmBtn.textContent = t('macros.unassign', { n: currentIdx });
    rmBtn.addEventListener('click', () => { closeMacroContextMenu(); onUnassign?.(currentIdx); });
    menu.append(rmBtn);
  }

  let firstFree = 0;
  for (let i = 1; i <= 16; i++) {
    const slot = macroMap?.[`macro_${i}`];
    if (!slot?.instanceId) { firstFree = i; break; }
  }
  if (firstFree > 0 && firstFree !== currentIdx) {
    const fastBtn = document.createElement('button');
    fastBtn.type = 'button';
    fastBtn.className = 'abdm-macro-menu__action abdm-macro-menu__action--primary';
    fastBtn.textContent = t('macros.assignFirstFree', { n: firstFree });
    fastBtn.addEventListener('click', () => { closeMacroContextMenu(); onAssign?.(firstFree); });
    menu.append(fastBtn);
  }

  const grid = document.createElement('div');
  grid.className = 'abdm-macro-menu__grid';
  for (let i = 1; i <= 16; i++) {
    const slot = macroMap?.[`macro_${i}`];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'abdm-macro-menu__slot';
    btn.toggleAttribute('data-assigned', Boolean(slot?.instanceId));
    btn.toggleAttribute('data-current', i === currentIdx);
    const desc = slot?.instanceId ? `${slot.instanceId}.${slot.paramId}` : t('macros.free');
    btn.textContent = `M${i} · ${desc}`;
    btn.title = btn.textContent;
    btn.addEventListener('click', () => { closeMacroContextMenu(); onAssign?.(i); });
    grid.append(btn);
  }
  menu.append(grid);
  document.body.append(menu);

  const rect = menu.getBoundingClientRect();
  const left = Math.min(x, Math.max(8, window.innerWidth - rect.width - 8));
  const top = Math.min(y, Math.max(8, window.innerHeight - rect.height - 8));
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;

  const onDown = (ev) => { if (!menu.contains(ev.target)) closeMacroContextMenu(); };
  const onKey = (ev) => { if (ev.key === 'Escape') closeMacroContextMenu(); };
  setTimeout(() => {
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
  }, 0);

  activeMenu = {
    el: menu,
    cleanup: () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    },
  };
}
