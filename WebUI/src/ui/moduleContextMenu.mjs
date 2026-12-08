import { t } from '../i18n/abdmI18n.mjs';
import { RACK_SKINS, skinLabel } from './skinManagerModal.mjs';

export function bindModuleContextMenu({ rowsWrap, onReorder, onTogglePin, onToggleLock, onRandomizeModule, onInitModule, onDuplicateModule, onDuplicateModuleWithCables, onToggleBypass, onLoadModulePreset, onSaveModulePreset, onLoadModuleSample, onLoadScalaTuning, onResetScalaTuning } = {}) {
  if (!rowsWrap) return () => {};
  let menu = null;
  let subMenu = null;

  const close = () => {
    if (subMenu) { subMenu.remove(); subMenu = null; }
    if (menu) { menu.remove(); menu = null; }
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('keydown', onKey);
  };
  const onOutside = (e) => {
    if (menu && !menu.contains(e.target) && (!subMenu || !subMenu.contains(e.target))) close();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };

  const onContextMenu = (e) => {
    if (e.target?.closest?.('[data-jack-id],[data-cable-id],[data-param-id],button,input')) return;
    const mod = e.target?.closest?.('[data-instance-id]');
    if (!mod) return;
    e.preventDefault();
    e.stopPropagation();
    close();

    const mods = [...rowsWrap.querySelectorAll('[data-instance-id]')];
    const idx = mods.indexOf(mod);
    if (idx < 0) return;

    const id = mod.dataset.instanceId;
    const prevId = idx > 0 ? mods[idx - 1].dataset.instanceId : null;
    const nextId = idx < mods.length - 1 ? mods[idx + 1].dataset.instanceId : null;

    menu = document.createElement('div');
    menu.className = 'abdm-ctx-menu';
    menu.style.cssText = `position:fixed;left:${e.clientX}px;top:${e.clientY}px;z-index:9999;min-width:180px;padding:4px;border-radius:6px;background:var(--mod-panel,var(--wf-surface,#181c22));border:1px solid var(--mod-border,var(--wf-border,#333));box-shadow:0 8px 24px rgba(0,0,0,0.45);font-size:12px;color:var(--mod-text,#e6edf3);`;

    const title = document.createElement('div');
    title.textContent = mod.querySelector('.mod-header-title, .mod-title')?.textContent?.trim() || id;
    title.style.cssText = 'padding:4px 8px;opacity:0.65;font-size:11px;border-bottom:1px solid var(--mod-border,rgba(255,255,255,0.1));margin-bottom:4px;';
    menu.appendChild(title);

    const addItem = (label, disabled, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.disabled = disabled;
      b.style.cssText = `display:block;width:100%;text-align:left;padding:6px 8px;border:0;background:transparent;color:inherit;border-radius:4px;cursor:${disabled ? 'default' : 'pointer'};opacity:${disabled ? '0.4' : '1'};`;
      if (!disabled) {
        b.addEventListener('mouseenter', () => { b.style.background = 'var(--wf-hover,rgba(255,255,255,0.08))'; });
        b.addEventListener('mouseleave', () => { b.style.background = 'transparent'; });
        b.addEventListener('click', () => { fn(); close(); });
      }
      menu.appendChild(b);
    };

    const locked = mod.dataset.locked === 'true';
    addItem(t('ctx.moveLeft'), locked || !prevId, () => onReorder?.(id, prevId, false));
    addItem(t('ctx.moveRight'), locked || !nextId, () => onReorder?.(id, nextId, true));
    if (onTogglePin) {
      const pinned = mod.dataset.pinned === 'true';
      addItem(t(pinned ? 'ctx.unpinRow' : 'ctx.pinRow'), locked, () => {
        const next = onTogglePin(id);
        mod.dataset.pinned = String(Boolean(next));
      });
    }
    if (onToggleLock) {
      addItem(t(locked ? 'ctx.unlockPos' : 'ctx.lockPos'), false, () => {
        const next = onToggleLock(id);
        mod.dataset.locked = String(Boolean(next));
      });
    }

    addItem(t(mod.dataset.bypassed === 'true' ? 'ctx.unbypassModule' : 'ctx.bypassModule'), false, () => { if (onToggleBypass) onToggleBypass(id); });
    addItem(t('ctx.initModule'), false, () => { if (onInitModule) onInitModule(id); });
    addItem(t('ctx.randomizeModule'), false, () => { if (onRandomizeModule) onRandomizeModule(id); });
    addItem(t('ctx.duplicateModule'), false, () => { if (onDuplicateModule) onDuplicateModule(id); });
    addItem(t('ctx.duplicateWithCables'), false, () => { if (onDuplicateModuleWithCables) onDuplicateModuleWithCables(id); });
    addItem(t('ctx.saveModulePreset'), false, () => { if (onSaveModulePreset) onSaveModulePreset(id); });
    addItem(t('ctx.loadModulePreset'), false, () => { if (onLoadModulePreset) onLoadModulePreset(id); });

    const modList = document.getElementById('rack-mount')?.__abdmModules;
    const mObj = modList?.find?.((x) => x.instanceId === id);
    const skinLocked = Boolean(mObj ? mObj.lockCustomSkin : mod.dataset.lockCustomSkin === 'true');
    addItem(t(skinLocked ? 'ctx.unlockSkin' : 'ctx.lockSkin'), false, () => {
      const next = !skinLocked;
      if (mObj) mObj.lockCustomSkin = next;
      if (next) mod.setAttribute('data-lock-custom-skin', 'true');
      else mod.removeAttribute('data-lock-custom-skin');
      document.getElementById('rack-mount')?.__abdmPushHistory?.(`lock skin ${id}`);
    });

    const skinTrig = document.createElement('button');
    skinTrig.type = 'button';
    skinTrig.textContent = t('ctx.skinMenu');
    skinTrig.style.cssText = 'display:block;width:100%;text-align:left;padding:6px 8px;border:0;background:transparent;color:inherit;border-radius:4px;cursor:pointer;border-top:1px solid var(--mod-border,rgba(255,255,255,0.1));margin-top:4px;';
    const openSub = () => {
      if (subMenu) subMenu.remove();
      subMenu = document.createElement('div');
      const r = skinTrig.getBoundingClientRect();
      const left = (r.right + 160 > window.innerWidth) ? Math.max(4, r.left - 162) : r.right + 2;
      subMenu.style.cssText = `position:fixed;left:${left}px;top:${Math.min(r.top, window.innerHeight - 160)}px;z-index:10000;min-width:158px;padding:4px;border-radius:6px;background:var(--mod-panel,var(--wf-surface,#181c22));border:1px solid var(--mod-border,var(--wf-border,#333));box-shadow:0 8px 24px rgba(0,0,0,0.45);font-size:12px;color:var(--mod-text,#e6edf3);`;
      const curSkin = mObj?.skin || mod.dataset.skin || 'inherit';
      for (const [val, lbl] of RACK_SKINS) {
        const sb = document.createElement('button');
        sb.type = 'button';
        sb.textContent = `${curSkin === val ? '* ' : '  '}${skinLabel(val, lbl)}`;
        sb.style.cssText = 'display:block;width:100%;text-align:left;padding:6px 8px;border:0;background:transparent;color:inherit;cursor:pointer;border-radius:4px;';
        sb.addEventListener('mouseenter', () => { sb.style.background = 'var(--wf-hover,rgba(255,255,255,0.08))'; });
        sb.addEventListener('mouseleave', () => { sb.style.background = 'transparent'; });
        sb.addEventListener('click', () => {
          mod.setAttribute('data-skin', val);
          if (mObj) mObj.skin = val;
          document.getElementById('rack-mount')?.__abdmPushHistory?.(`skin ${id}`);
          close();
        });
        subMenu.appendChild(sb);
      }
      document.body.appendChild(subMenu);
    };
    skinTrig.addEventListener('mouseenter', () => { skinTrig.style.background = 'var(--wf-hover,rgba(255,255,255,0.08))'; openSub(); });
    skinTrig.addEventListener('mouseleave', () => { skinTrig.style.background = 'transparent'; });
    skinTrig.addEventListener('click', (ev) => { ev.stopPropagation(); openSub(); });
    menu.appendChild(skinTrig);

    const modId = mObj?.moduleId || mod.dataset.moduleId;
    if (modId === 'user_sampler' && onLoadModuleSample) {
      addItem(t('ctx.loadWavSample'), false, () => onLoadModuleSample(id));
    }
    if (modId === 'quantizer' && onLoadScalaTuning) {
      addItem(t('ctx.loadScalaTuning'), false, () => onLoadScalaTuning(id));
      const scalaLoaded = Boolean(mObj?.tuningName || (Array.isArray(mObj?.tuningTable) && mObj.tuningTable.length > 0));
      if (scalaLoaded && onResetScalaTuning) {
        addItem(t('ctx.resetTuning'), false, () => onResetScalaTuning(id));
      }
    }
    if (typeof window.__abdmOpenSpecEditor === 'function' && modId) {
      addItem('Editar JSON (.module.json)', false, () => window.__abdmOpenSpecEditor(modId));
    }

    document.body.appendChild(menu);
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('keydown', onKey);
  };

  rowsWrap.addEventListener('contextmenu', onContextMenu);
  return () => { close(); rowsWrap.removeEventListener('contextmenu', onContextMenu); };
}
