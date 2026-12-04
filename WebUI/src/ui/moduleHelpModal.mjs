import { createModalDialog } from '@abdsynths/shared/components';
import { getLocale, t } from '../i18n/abdmI18n.mjs';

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
    badge: 'MODULE DOCS',
    title: 'Module',
    className: 'abdm-help-dialog',
    size: 'lg',
    mode: 'modal',
    closedby: 'any',
    closeLabel: t('common.close'),
  });

  const open = async (moduleId) => {
    const spec = getSpecsById?.()?.get(moduleId);
    if (!spec) return;
    const loc = getLocale() === 'en' ? 'en' : 'es';
    shell.titleEl.textContent = spec.metadata.name;
    const pKey = `palette.profiles.${spec.export.profile}`;
    const pTxt = t(pKey);
    shell.badgeEl.textContent = `${spec.metadata.rack.hp} HP · ${pTxt === pKey ? spec.export.profile : pTxt}`;
    shell.body.innerHTML = '<p class="abdm-help-loading">...</p>';
    shell.dialog.removeAttribute('data-theme');
    shell.open();

    let doc = null;
    try {
      const all = await loadHelpDocs();
      doc = all?.[moduleId] ?? null;
    } catch { /* fallback to spec description */ }

    const summary = doc?.summary?.[loc] || spec.metadata.description || '';
    const flow = doc?.signalFlow?.[loc] || '';
    const ksoloti = doc?.ksolotiNote?.[loc] || '';
    const tips = Array.isArray(doc?.tips?.[loc]) ? doc.tips[loc] : [];
    const portsHtml = (spec.ports ?? []).map((p) => `<span class="abdm-help-chip"><b>${esc(p.direction.toUpperCase())}</b> ${esc(p.label)} (${esc(p.type)})</span>`).join('');
    const paramsHtml = Object.entries(spec.params ?? {}).map(([, p]) => `<span class="abdm-help-chip">${esc(p.label)}: ${p.min}..${p.max}${p.units ? ` ${esc(p.units)}` : ''}</span>`).join('');

    shell.body.innerHTML = `
      <div class="abdm-help-hero">
        <div class="abdm-help-media"><img class="abdm-help-img" src="/assets/modules/${esc(spec.id)}.webp" alt="${esc(spec.metadata.name)}" /></div>
        <div class="abdm-help-main">
          <p class="abdm-help-summary">${esc(summary)}</p>
          ${flow ? `<div class="abdm-help-block"><span class="abdm-help-label">${loc === 'en' ? 'Signal Flow' : 'Flujo de señal'}</span><p>${esc(flow)}</p></div>` : ''}
          ${ksoloti ? `<div class="abdm-help-block"><span class="abdm-help-label">Ksoloti / Axoloti</span><p>${esc(ksoloti)}</p></div>` : ''}
        </div>
      </div>
      ${tips.length ? `<div class="abdm-help-block"><span class="abdm-help-label">${loc === 'en' ? 'Patching Tips' : 'Consejos de patching'}</span><ul class="abdm-help-tips">${tips.map((tip) => `<li>${esc(tip)}</li>`).join('')}</ul></div>` : ''}
      <div class="abdm-help-block"><span class="abdm-help-label">${loc === 'en' ? 'Ports' : 'Puertos'}</span><div class="abdm-help-chips">${portsHtml}</div></div>
      ${paramsHtml ? `<div class="abdm-help-block"><span class="abdm-help-label">${loc === 'en' ? 'Parameters' : 'Parámetros'}</span><div class="abdm-help-chips">${paramsHtml}</div></div>` : ''}`;
    shell.body.querySelector('.abdm-help-img')?.addEventListener('error', (ev) => {
      const ph = document.createElement('span');
      ph.className = 'abd-kit-tt-placeholder abdm-help-placeholder';
      ph.textContent = '?';
      ev.currentTarget.replaceWith(ph);
    });
  };

  return { open, destroy: () => shell.destroy?.() };
}
