import { createModalDialog } from '@abdsynths/shared/components';
import { importAxpToAbdmod } from '../io/axpImporter.mjs';
import { importPdToAbdmod } from '../io/pdImporter.mjs';

export function openAxpImportConfirmModal({ xmlText, pdText, specsById, onConfirm, onNotice } = {}) {
  const isPd = typeof pdText === 'string';
  const catalog = specsById || document.getElementById('rack-mount')?.__abdmSpecsById;
  let res;
  try {
    res = isPd ? importPdToAbdmod(pdText, catalog) : importAxpToAbdmod(xmlText, catalog);
  } catch (err) {
    onNotice?.(`Error ${isPd ? '.pd' : '.axp'}: ${err.message}`);
    return;
  }

  const shell = createModalDialog({ title: isPd ? 'IMPORTAR PURE DATA (.pd)' : 'IMPORTAR KSOLOTI (.axp)', badge: isPd ? 'PD' : 'AXP', size: 'md' });
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:10px;font-size:12px;';

  const summary = document.createElement('div');
  summary.textContent = res.mappedCount > 0
    ? `Se importaran ${res.mappedCount} modulos compatibles y se reemplazara el rack actual.`
    : 'No se ha encontrado ningun modulo compatible en este fichero .axp.';
  wrap.appendChild(summary);

  if (res.mappedCount > 0) {
    const okList = document.createElement('div');
    okList.style.cssText = 'padding:6px 8px;border:1px solid var(--color-panel-border-dim);border-radius:4px;background:var(--color-panel-surface);font-size:11px;';
    okList.textContent = `Compatibles: ${res.patch.rack.modules.map((m) => m.moduleId).join(', ')}`;
    wrap.appendChild(okList);
  }

  if (res.unsupportedObjects?.length) {
    const warn = document.createElement('div');
    warn.style.cssText = 'padding:6px 8px;border:1px solid var(--color-warning);border-radius:4px;font-size:11px;max-height:110px;overflow:auto;';
    warn.textContent = `Omitidos sin equivalencia (${res.unsupportedObjects.length}): ${res.unsupportedObjects.map((o) => o.type).join(', ')}`;
    wrap.appendChild(warn);
  }

  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;margin-top:4px;';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn btn-xs btn-outline';
  cancelBtn.textContent = 'Cancelar';
  cancelBtn.addEventListener('click', () => shell.close());

  const okBtn = document.createElement('button');
  okBtn.type = 'button';
  okBtn.className = 'btn btn-xs btn-outline';
  okBtn.textContent = 'Importar al Rack';
  okBtn.disabled = res.mappedCount === 0;
  okBtn.addEventListener('click', () => {
    shell.close();
    onConfirm?.(res);
  });

  actions.append(cancelBtn, okBtn);
  wrap.appendChild(actions);
  shell.setContent(wrap);
  shell.open();
}
