// Lista de presets del directorio de trabajo. Sustituye al selector generico cuando el host
// (nativo o dev server) puede enumerar Presets/Modules y Presets/Patches; el boton inferior
// sigue abriendo el selector de fichero para presets que vivan fuera de esas carpetas.
import { createModalDialog } from '@abdsynths/shared/components';
import { t } from '../i18n/abdmI18n.mjs';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const TITLES = { module: 'presetPicker.titleModule', patch: 'presetPicker.titlePatch', selection: 'presetPicker.titleSelection' };

export function createPresetPicker() {
  let current = null;
  const shell = createModalDialog({
    id: 'abdm-preset-picker-dialog',
    badge: t('presetPicker.badge'),
    title: t('presetPicker.titleModule'),
    className: 'abdm-preset-dialog',
    size: 'md',
    mode: 'modal',
    closedby: 'any',
    closeLabel: t('common.close'),
  });

  const render = () => {
    const opts = current;
    const files = opts?.files ?? [];
    shell.titleEl.textContent = t(TITLES[opts?.kind] ?? 'presetPicker.titleModule');
    shell.body.innerHTML = `
      <div class="abdm-preset-list-wrap">
        <span class="abdm-settings-hint">${esc(opts?.dir ?? '')}</span>
        <div class="abdm-preset-list">
          ${files.length
            ? files.map((f) => `<button type="button" class="abdm-settings-btn abdm-preset-item" data-preset-file="${esc(f)}">${esc(f)}</button>`).join('')
            : `<p class="abdm-settings-hint">${esc(t('presetPicker.empty'))}</p>`}
        </div>
        <button type="button" class="abdm-settings-btn" id="abdm-preset-browse">${esc(t('presetPicker.browse'))}</button>
      </div>`;

    for (const btn of shell.body.querySelectorAll('[data-preset-file]')) {
      btn.addEventListener('click', () => {
        const file = btn.getAttribute('data-preset-file');
        shell.close();
        opts?.onPick?.(file);
      });
    }
    shell.body.querySelector('#abdm-preset-browse')?.addEventListener('click', () => {
      shell.close();
      opts?.onBrowse?.();
    });
  };

  return {
    open: (opts) => { current = opts; render(); shell.open(); },
    close: () => shell.close(),
    isOpen: () => shell.isOpen(),
    destroy: () => shell.destroy?.(),
  };
}
