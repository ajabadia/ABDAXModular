import { createModalDialog } from '@abdsynths/shared/components';
import { onLocaleChange, t } from '../i18n/abdmI18n.mjs';

export const RACK_SKINS = [
  ['inherit', 'Heredar del rack'],
  ['moog', 'Moog (Nogal)'],
  ['doepfer', 'Doepfer (Aluminio)'],
  ['industrial', 'Industrial (Grafito)'],
  ['juno', 'Juno-106'],
  ['ms2000', 'MS2000'],
  ['cz101', 'CZ-101'],
  ['deepmind', 'DeepMind 12'],
];
const SKINS = RACK_SKINS;

/** Solo la entrada heredada necesita traduccion; el resto son nombres propios de skin. */
export const skinLabel = (val, txt) => (val === 'inherit' ? t('skins.inherit') : txt);

const applyDomSkin = (m, defaultSkin) => {
  const el = document.querySelector(`.module-chassis[data-instance-id="${m.instanceId}"]`);
  if (!el) return;
  el.setAttribute('data-skin', m.skin ?? defaultSkin ?? 'inherit');
  if (m.lockCustomSkin) el.setAttribute('data-lock-custom-skin', 'true');
  else el.removeAttribute('data-lock-custom-skin');
};

export function openSkinManagerModal({ getRackState } = {}) {
  const state = getRackState?.() || {};
  const specs = state.specsById;
  const domModules = [...document.querySelectorAll('#rack-mount .module-chassis[data-instance-id]')].map((el) => ({
    instanceId: el.dataset.instanceId,
    moduleId: el.dataset.moduleId,
    skin: el.dataset.skin || 'inherit',
    lockCustomSkin: el.dataset.lockCustomSkin === 'true',
  }));
  const modules = state.modules?.length ? state.modules : domModules;

  let unsubLocale = () => {};
  const shell = createModalDialog({
    title: t('skins.title'),
    badge: t('skins.badge'),
    size: 'lg',
    onClose: () => unsubLocale(),
  });
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:10px;';

  const top = document.createElement('div');
  top.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-bottom:8px;border-bottom:1px solid var(--color-panel-border-dim);';
  const lbl = document.createElement('span');
  lbl.textContent = t('skins.applyToUnlocked');
  lbl.style.cssText = 'font-size:11px;opacity:0.8;';

  const list = document.createElement('div');
  list.style.cssText = 'display:flex;flex-direction:column;gap:6px;max-height:55vh;min-height:140px;overflow-y:auto;padding-right:4px;';

  const getSpec = (mid) => (typeof specs?.get === 'function' ? specs.get(mid) : specs?.[mid]);

  const renderTop = () => {
    top.replaceChildren(lbl);
    for (const [val, txt] of SKINS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-xs btn-outline';
      b.textContent = skinLabel(val, txt);
      b.addEventListener('click', () => {
        for (const m of modules) {
          if (m.lockCustomSkin) continue;
          m.skin = val;
          applyDomSkin(m, getSpec(m.moduleId)?.metadata?.defaultSkin);
        }
        renderRows();
      });
      top.appendChild(b);
    }
  };

  const renderRows = () => {
    list.replaceChildren();
    for (const m of modules) {
      const spec = getSpec(m.moduleId);
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--color-panel-border-dim);border-radius:4px;background:var(--color-panel-surface);';

      const domName = document.querySelector(`.module-chassis[data-instance-id="${m.instanceId}"] .mod-header__name`)?.textContent?.trim();
      const name = document.createElement('div');
      name.style.cssText = 'flex:1;min-width:140px;font-size:12px;';
      name.textContent = `${spec?.metadata?.name || domName || m.moduleId} (${m.instanceId})`;

      const sel = document.createElement('select');
      sel.style.cssText = 'padding:3px 6px;border-radius:4px;border:1px solid var(--color-panel-border);background:var(--color-bg-base);color:var(--color-text-main);font-size:11px;';
      for (const [val, txt] of SKINS) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = skinLabel(val, txt);
        opt.selected = (m.skin || 'inherit') === val;
        sel.appendChild(opt);
      }
      sel.addEventListener('change', () => { m.skin = sel.value; applyDomSkin(m, spec?.metadata?.defaultSkin); });

      const lockLbl = document.createElement('label');
      lockLbl.style.cssText = 'display:inline-flex;align-items:center;gap:4px;font-size:11px;cursor:pointer;';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = Boolean(m.lockCustomSkin);
      chk.addEventListener('change', () => { m.lockCustomSkin = chk.checked; applyDomSkin(m, spec?.metadata?.defaultSkin); });
      lockLbl.append(chk, document.createTextNode(t('skins.protect')));

      row.append(name, sel, lockLbl);
      list.appendChild(row);
    }
  };

  unsubLocale = onLocaleChange(() => {
    shell.setTitle(t('skins.title'));
    shell.setBadge(t('skins.badge'));
    shell.closeBtn?.setAttribute('aria-label', t('common.close'));
    lbl.textContent = t('skins.applyToUnlocked');
    if (shell.isOpen()) { renderTop(); renderRows(); }
  });

  renderTop();
  renderRows();
  wrap.append(top, list);
  shell.setContent(wrap);
  shell.open();
}
