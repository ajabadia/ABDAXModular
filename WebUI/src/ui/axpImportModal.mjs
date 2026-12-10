import { createModalDialog } from '@abdsynths/shared/components';
import { importAxpToAbdmod } from '../io/axpImporter.mjs';
import { importPchToAbdmod } from '../io/pchImporter.mjs';
import { importPdToAbdmod } from '../io/pdImporter.mjs';
import { buildImportSummary, detectImportFormat, formatImportError } from './axpImportSummary.mjs';
import { t } from '../i18n/abdmI18n.mjs';

const BLOCK = 'padding:6px 8px;border-radius:4px;font-size:11px;';
const block = (text, style) => {
  const el = document.createElement('div');
  el.style.cssText = `${BLOCK}${style}`;
  el.textContent = text;
  return el;
};
// Silenciado: objetos/pines que no llegan al rack por diseno, sin efecto en el audio.
const mutedBlock = (text) => block(text, 'border:1px solid var(--color-panel-border-dim);background:var(--color-panel-surface);');
// Aviso: lo que se pierde o se descarta; con scroll si la lista puede ser larga.
const warnBlock = (text, scroll = false) => block(text, `border:1px solid var(--color-warning);${scroll ? 'max-height:110px;overflow:auto;' : ''}`);

export function openAxpImportConfirmModal({ xmlText, pdText, pchText, fileName, specsById, onConfirm, onNotice } = {}) {
  const format = detectImportFormat(pdText, pchText);
  const catalog = specsById || document.getElementById('rack-mount')?.__abdmSpecsById;
  let res;
  try {
    if (format === 'pch') {
      const name = String(fileName ?? '').replace(/\.pch$/i, '').trim() || 'Nord Modular G1';
      res = importPchToAbdmod(pchText, catalog, { name });
    } else if (format === 'pd') {
      res = importPdToAbdmod(pdText, catalog);
    } else {
      res = importAxpToAbdmod(xmlText, catalog);
    }
  } catch (err) {
    onNotice?.(formatImportError(format, err.message), 'error');
    return;
  }

  const view = buildImportSummary(res, format);
  const shell = createModalDialog({ title: view.title, badge: view.badge, size: 'md' });
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:10px;font-size:12px;';

  const summary = document.createElement('div');
  summary.textContent = view.summaryText;
  wrap.appendChild(summary);

  if (view.modulesText) wrap.appendChild(mutedBlock(view.modulesText));
  if (view.infoText) wrap.appendChild(mutedBlock(view.infoText));
  if (view.ignoredText) wrap.appendChild(mutedBlock(view.ignoredText));
  if (view.unsupportedText) wrap.appendChild(warnBlock(view.unsupportedText, true));
  if (view.droppedText) wrap.appendChild(warnBlock(view.droppedText));
  if (view.warningsText) wrap.appendChild(warnBlock(view.warningsText, true));

  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;margin-top:4px;';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn btn-xs btn-outline';
  cancelBtn.textContent = t('importModal.cancel');
  cancelBtn.addEventListener('click', () => shell.close());

  const okBtn = document.createElement('button');
  okBtn.type = 'button';
  okBtn.className = 'btn btn-xs btn-outline';
  okBtn.textContent = t('importModal.confirm');
  okBtn.disabled = !view.canImport;
  okBtn.addEventListener('click', () => {
    shell.close();
    onConfirm?.(res);
  });

  actions.append(cancelBtn, okBtn);
  wrap.appendChild(actions);
  shell.setContent(wrap);
  shell.open();
}
