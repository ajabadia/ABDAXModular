import { createModalDialog } from '@abdsynths/shared/components';
import { getLocale, onLocaleChange, setLocale, t } from '../i18n/abdmI18n.mjs';
import { presetDir } from '../io/presetStore.mjs';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function renderMidiCol(list, heading, interactive = false) {
  const rows = list?.length
    ? list.map((d) => {
        const cls = interactive ? 'abdm-midi-row abdm-midi-row--btn' : 'abdm-midi-row';
        const attrs = interactive ? ` data-midi-input-id="${esc(d.id)}" data-enabled="${d.enabled ? '1' : '0'}" role="button" tabindex="0"` : '';
        return `<div class="${cls}"${attrs}><span class="abdm-midi-name" title="${esc(d.name)}">${esc(d.name)}</span><span class="abdm-midi-state">${esc(t(d.enabled ? 'abdmSettings.midiConnected' : 'abdmSettings.midiDisconnected'))}</span></div>`;
      }).join('')
    : `<p class="abdm-midi-empty">${esc(t('abdmSettings.midiEmpty'))}</p>`;
  return `<div class="abdm-midi-col"><span class="abdm-midi-col__title">${esc(heading)}</span>${rows}</div>`;
}

export function createAbdmSettingsModal({ bridge, getSampleRate, getScheme, onSchemeChange, onNotice, onCommitted } = {}) {
  let state = bridge?.loadLocalSettingsFallback?.() ?? { workingDirectory: '', locale: getLocale(), colorScheme: getScheme?.() || 'dark' };
  const shell = createModalDialog({
    id: 'abdm-settings-dialog',
    badge: t('abdmSettings.badge'),
    title: t('abdmSettings.title'),
    className: 'abdm-settings-dialog',
    size: 'md',
    mode: 'modal',
    closedby: 'any',
    closeLabel: t('common.close'),
  });

  const commit = (nextPartial = {}) => {
    state = { ...state, ...nextPartial };
    bridge?.updateSystemSettings?.(state);
    onCommitted?.(state);
    onNotice?.(t('abdmSettings.savedNotice'));
  };

  const render = () => {
    const sr = Math.round(getSampleRate?.() || 48000);
    const isNative = Boolean(bridge?.isNative);
    const midi = bridge?.getMidiDevices?.() ?? { inputs: [], outputs: [] };
    const locale = getLocale();
    const scheme = getScheme?.() || state.colorScheme || 'dark';
    const engineTxt = t(isNative ? 'abdmSettings.engineNative' : 'abdmSettings.engineWasm', { sr });
    const midiHint = isNative ? t('abdmSettings.midiNativeHint') : t('abdmSettings.midiWebHint');

    shell.body.innerHTML = `
      <div class="abdm-settings-grid">
        <div class="abdm-settings-field abdm-settings-field--full">
          <label class="abdm-settings-label" for="abdm-set-workdir">${esc(t('abdmSettings.workDirLabel'))}</label>
          <div class="abdm-settings-row">
            <input type="text" class="abdm-settings-input" id="abdm-set-workdir" value="${esc(state.workingDirectory)}" placeholder="${esc(t('abdmSettings.workDirPlaceholder'))}" />
            <button type="button" class="abdm-settings-btn" id="abdm-btn-browse">${esc(t('abdmSettings.browseBtn'))}</button>
          </div>
          <span class="abdm-settings-hint">${esc(t('abdmSettings.workDirHint'))}</span>
        </div>
        <div class="abdm-settings-field abdm-settings-field--full">
          <span class="abdm-settings-label">${esc(t('abdmSettings.presetDirsSection'))}</span>
          <div class="abdm-settings-row"><span class="abdm-settings-hint">${esc(t('abdmSettings.presetModulesDir'))}: ${esc(presetDir('module', state.workingDirectory) || '-')}</span></div>
          <div class="abdm-settings-row"><span class="abdm-settings-hint">${esc(t('abdmSettings.presetPatchesDir'))}: ${esc(presetDir('patch', state.workingDirectory) || '-')}</span></div>
          <span class="abdm-settings-hint">${esc(t('abdmSettings.presetDirsHint'))}</span>
        </div>
        <label class="abdm-settings-field">
          <span class="abdm-settings-label">${esc(t('abdmSettings.localeLabel'))}</span>
          <select class="abdm-settings-select" id="abdm-set-locale">
            <option value="es"${locale === 'es' ? ' selected' : ''}>Espanol (ES)</option>
            <option value="en"${locale === 'en' ? ' selected' : ''}>English (EN)</option>
          </select>
        </label>
        <label class="abdm-settings-field">
          <span class="abdm-settings-label">${esc(t('abdmSettings.uiSchemeLabel'))}</span>
          <select class="abdm-settings-select" id="abdm-set-scheme">
            <option value="dark"${scheme === 'dark' ? ' selected' : ''}>${esc(t('abdmSettings.schemeDark'))}</option>
            <option value="light"${scheme === 'light' ? ' selected' : ''}>${esc(t('abdmSettings.schemeLight'))}</option>
          </select>
        </label>
        <div class="abdm-settings-field abdm-settings-field--full">
          <span class="abdm-settings-label">${esc(t('abdmSettings.engineLabel'))}</span>
          <div class="abdm-settings-pill">${esc(engineTxt)}</div>
        </div>
        <div class="abdm-settings-field abdm-settings-field--full">
          <div class="abdm-settings-row" style="justify-content: space-between;">
            <span class="abdm-settings-label">${esc(t('abdmSettings.midiSection'))}</span>
            <button type="button" class="abdm-settings-btn" id="abdm-btn-refresh-midi">${esc(t('abdmSettings.midiRefresh'))}</button>
          </div>
          <div class="abdm-midi-grid">
            ${renderMidiCol(midi.inputs, t('abdmSettings.midiInputs'), isNative && midi.isStandalone)}
            ${renderMidiCol(midi.outputs, t('abdmSettings.midiOutputs'), false)}
          </div>
          <span class="abdm-settings-hint">${esc(midiHint)}</span>
        </div>
        <div class="abdm-settings-field abdm-settings-field--full">
          <span class="abdm-settings-label">${esc(t('abdmSettings.ksolotiSection'))}</span>
          <div class="abdm-midi-grid">
            <input type="text" class="abdm-settings-input" data-ksoloti-path="axolotiFactory" value="${esc(state.ksolotiPaths?.axolotiFactory || '')}" placeholder="Ruta axoloti-factory..." />
            <input type="text" class="abdm-settings-input" data-ksoloti-path="axolotiContrib" value="${esc(state.ksolotiPaths?.axolotiContrib || '')}" placeholder="Ruta axoloti-contrib..." />
            <input type="text" class="abdm-settings-input" data-ksoloti-path="ksolotiObjects" value="${esc(state.ksolotiPaths?.ksolotiObjects || '')}" placeholder="Ruta ksoloti-objects..." />
            <input type="text" class="abdm-settings-input" data-ksoloti-path="ksolotiContrib" value="${esc(state.ksolotiPaths?.ksolotiContrib || '')}" placeholder="Ruta ksoloti-contrib..." />
          </div>
        </div>
      </div>`;

    const dirIn = shell.body.querySelector('#abdm-set-workdir');
    dirIn?.addEventListener('change', () => commit({ workingDirectory: dirIn.value.trim() }));
    shell.body.querySelector('#abdm-btn-browse')?.addEventListener('click', async () => {
      const picked = await bridge?.chooseWorkingDir?.();
      if (picked && dirIn) { dirIn.value = picked; commit({ workingDirectory: picked }); }
    });
    shell.body.querySelector('#abdm-set-locale')?.addEventListener('change', (e) => {
      const nextLocale = e.target.value;
      setLocale(nextLocale);
      commit({ locale: nextLocale });
    });
    shell.body.querySelector('#abdm-set-scheme')?.addEventListener('change', (e) => {
      const nextScheme = e.target.value;
      onSchemeChange?.(nextScheme);
      commit({ colorScheme: nextScheme });
    });
    shell.body.querySelector('#abdm-btn-refresh-midi')?.addEventListener('click', () => {
      bridge?.refreshMidiDevices?.();
      render();
    });
    for (const row of shell.body.querySelectorAll('[data-midi-input-id]')) {
      const toggle = () => bridge?.selectMidiInput?.(row.getAttribute('data-enabled') === '1' ? '' : row.getAttribute('data-midi-input-id'));
      row.addEventListener('click', toggle);
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
    }
    for (const kIn of shell.body.querySelectorAll('[data-ksoloti-path]')) {
      kIn.addEventListener('change', () => {
        const key = kIn.getAttribute('data-ksoloti-path');
        commit({ ksolotiPaths: { ...(state.ksolotiPaths || {}), [key]: kIn.value.trim() } });
      });
    }
  };

  const unsubLocale = onLocaleChange(() => {
    shell.badgeEl.textContent = t('abdmSettings.badge');
    shell.titleEl.textContent = t('abdmSettings.title');
    if (shell.isOpen()) render();
  });

  const syncFromHost = (next) => {
    if (!next || typeof next !== 'object') return;
    state = { ...state, ...next };
    if (next.locale === 'es' || next.locale === 'en') setLocale(next.locale);
    if (next.colorScheme === 'dark' || next.colorScheme === 'light') onSchemeChange?.(next.colorScheme);
    if (shell.isOpen()) render();
  };

  const open = () => {
    shell.dialog.removeAttribute('data-theme');
    render();
    shell.open();
  };

  return {
    open,
    toggle: () => (shell.isOpen() ? shell.close() : open()),
    syncFromHost,
    destroy: () => { unsubLocale(); shell.destroy?.(); },
  };
}
