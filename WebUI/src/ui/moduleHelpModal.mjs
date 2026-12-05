import { createModalDialog } from '@abdsynths/shared/components';
import { getLocale, onLocaleChange, t } from '../i18n/abdmI18n.mjs';
import { customModuleHelp } from '../preview/workingDirModules.mjs';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let helpCache = null;
async function loadHelpDocs() {
  if (helpCache) return helpCache;
  const res = await fetch('/specs/docs/modules_help.json');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  helpCache = await res.json();
  return helpCache;
}

export function createModuleHelpModal({ getSpecsById } = {}) {
  const shell = createModalDialog({
    id: 'abdm-module-help-dialog',
    badge: t('help.badge'),
    title: t('help.title'),
    className: 'abdm-help-dialog',
    size: 'lg',
    mode: 'modal',
    closedby: 'any',
    closeLabel: t('common.close'),
  });

  let currentId = null;

  const paint = async (moduleId) => {
    const spec = getSpecsById?.()?.get(moduleId);
    if (!spec) return;
    const loc = getLocale() === 'en' ? 'en' : 'es';
    const nameKey = `moduleNames.${spec.id}`;
    const localizedName = t(nameKey);
    const displayName = localizedName === nameKey ? spec.metadata.name : localizedName;
    shell.titleEl.textContent = displayName;
    const pKey = `palette.profiles.${spec.export.profile}`;
    const pTxt = t(pKey);
    shell.badgeEl.textContent = `${spec.metadata.rack.hp} HP · ${pTxt === pKey ? spec.export.profile : pTxt}`;

    let doc = customModuleHelp.get(moduleId) ?? null;
    try {
      if (!doc) doc = (await loadHelpDocs())?.[moduleId] ?? null;
    } catch { /* fallback to spec description */ }

    const summary = doc?.summary?.[loc] || spec.metadata.description || '';
    const flow = doc?.signalFlow?.[loc] || '';
    const ksoloti = doc?.ksolotiNote?.[loc] || '';
    const tips = Array.isArray(doc?.tips?.[loc]) ? doc.tips[loc] : [];
    const portsHtml = (spec.ports ?? []).map((p) => `<span class="abdm-help-chip"><b>${esc(p.direction.toUpperCase())}</b> ${esc(p.label)} (${esc(p.type)})</span>`).join('');
    const paramsHtml = Object.entries(spec.params ?? {}).map(([, p]) => `<span class="abdm-help-chip">${esc(p.label)}: ${p.min}..${p.max}${p.units ? ` ${esc(p.units)}` : ''}</span>`).join('');

    shell.body.innerHTML = `
      <div class="abdm-help-hero">
        <div class="abdm-help-media"><img class="abdm-help-img" src="/assets/modules/${esc(spec.id)}.webp" alt="${esc(displayName)}" /></div>
        <div class="abdm-help-main">
          <p class="abdm-help-summary">${esc(summary)}</p>
          ${flow ? `<div class="abdm-help-block"><span class="abdm-help-label">${t('help.signalFlow')}</span><p>${esc(flow)}</p></div>` : ''}
          ${ksoloti ? `<div class="abdm-help-block"><span class="abdm-help-label">Ksoloti / Axoloti</span><p>${esc(ksoloti)}</p></div>` : ''}
        </div>
      </div>
      ${tips.length ? `<div class="abdm-help-block"><span class="abdm-help-label">${t('help.tips')}</span><ul class="abdm-help-tips">${tips.map((tip) => `<li>${esc(tip)}</li>`).join('')}</ul></div>` : ''}
      <div class="abdm-help-block"><span class="abdm-help-label">${t('help.ports')}</span><div class="abdm-help-chips">${portsHtml}</div></div>
      ${paramsHtml ? `<div class="abdm-help-block"><span class="abdm-help-label">${t('help.params')}</span><div class="abdm-help-chips">${paramsHtml}</div></div>` : ''}`;
    shell.body.querySelector('.abdm-help-img')?.addEventListener('error', (ev) => {
      const ph = document.createElement('span');
      ph.className = 'abd-kit-tt-placeholder abdm-help-placeholder';
      ph.textContent = '?';
      ev.currentTarget.replaceWith(ph);
    });
  };

  const open = async (moduleId) => {
    if (!getSpecsById?.()?.get(moduleId)) return;
    currentId = moduleId;
    shell.body.innerHTML = '<p class="abdm-help-loading">...</p>';
    shell.dialog.removeAttribute('data-theme');
    shell.open();
    await paint(moduleId);
  };

  const unsubLocale = onLocaleChange(() => {
    if (!currentId || !shell.isOpen()) return;
    shell.closeBtn?.setAttribute('aria-label', t('common.close'));
    paint(currentId);
  });

  return { open, destroy: () => { unsubLocale(); shell.destroy?.(); } };
}
