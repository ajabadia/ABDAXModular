import { createSynthNavBar } from '@abdsynths/shared/components';
import { getLocale, onLocaleChange, setLocale, t } from '../i18n/abdmI18n.mjs';
import { buildAbdmMenus } from './abdmMenus.mjs';
import { openSkinManagerModal } from './skinManagerModal.mjs';
import { openModularUnifiedBankModal } from './modularUnifiedBank.mjs';
import { openRoutingModal } from './routingModal.mjs';
import { openAxpImportConfirmModal } from './axpImportModal.mjs';
import { runPchNavbarImport } from './pchNavbarImport.mjs';

const readScheme = () => {
  try {
    const saved = localStorage.getItem('color-scheme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* ignore */ }
  return 'dark';
};

export const applyUiScheme = (scheme) => {
  const mode = scheme === 'light' ? 'light' : 'dark';
  const theme = mode === 'light' ? 'ms2000-light' : 'ms2000';
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.style.colorScheme = mode;
  document.body?.setAttribute('data-theme', theme);
  try { localStorage.setItem('color-scheme', mode); } catch { /* ignore */ }
  return mode;
};

export function mountAbdmNavbar(container, callbacks = {}) {
  // Avisos de bancos e importaciones: mismo canal que el resto (log de sesion + pill).
  const forwardNotice = (message, severity) => callbacks.onNotice?.(message, severity);
  let locale = getLocale();
  let uiScheme = applyUiScheme(readScheme());
  const savedMax = Number(localStorage.getItem('abdm.maxPolyVoices') || 8); window.__abdmMaxVoices = savedMax;
  const savedAxp = localStorage.getItem('abdm.axpProfile') || 'stock'; window.__abdmAxpProfile = savedAxp;
  let lastState = { canUndo: false, canRedo: false, activeSlot: 'A', hasCompareB: false, cabinetSkin: 'moog', showNormalled: true, cablesHidden: false, diag440: false, maxPolyVoices: savedMax, axpProfile: savedAxp };

  const rightSlot = document.createElement('div'); rightSlot.className = 'abdm-nav-right-controls';

  const makeBtn = (id, cls, text, attrs = {}) => {
    const b = document.createElement('button');
    b.id = id;
    b.className = cls;
    b.type = 'button';
    b.textContent = text;
    for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v);
    return b;
  };
  const audioBtn = makeBtn('audio-toggle-btn', 'preview-toggle', t('status.activateAudio'), { 'aria-pressed': 'false', 'data-nav-pin': 'true' });
  const panicBtn = makeBtn('panic-btn', 'preview-action', t('status.panicBtn'), { 'aria-label': t('status.panicAria'), 'data-nav-pin': 'true' });
  const statusSpan = document.createElement('span');
  statusSpan.id = 'audio-status'; statusSpan.className = 'preview-audio-status'; statusSpan.dataset.navPin = 'true';
  statusSpan.textContent = t('status.audioOff');
  const addBtn = makeBtn('add-module', 'preview-action', t('status.addModuleBtn'), { 'aria-label': t('status.addModuleAria'), 'data-nav-priority': '7' });
  addBtn.addEventListener('click', () => callbacks.onAddModule?.());
  // Indicador de zoom: el texto lo pone updateState y el clic vuelve al 100 %.
  const zoomBtn = makeBtn('rack-zoom-btn', 'preview-action', '100%', { 'aria-label': t('rack.zoomAria'), title: t('rack.zoomAria'), 'data-nav-pin': 'true' });
  zoomBtn.addEventListener('click', () => callbacks.onZoomReset?.());
  const recordBtn = makeBtn('record-wav', 'preview-action', t('status.recordWav'), { 'aria-pressed': 'false', 'aria-label': t('status.recordWav'), 'data-nav-pin': 'true' });
  recordBtn.addEventListener('click', () => callbacks.onToggleRecord?.());
  const bankMgrBtn = makeBtn('abdm-bank-mgr-btn', 'preview-action', t('nav.bankMgr'), { 'aria-label': t('nav.bankMgrAria'), 'data-nav-pin': 'true' });
  bankMgrBtn.addEventListener('click', () => openModularUnifiedBankModal({ getRackState: callbacks.getRackState, onNotice: forwardNotice, locale }));

  const transportMount = document.createElement('div'); transportMount.id = 'abdm-transport-mount'; transportMount.dataset.navPin = 'true';
  const transportBtns = [
    ['seq', makeBtn('abdm-seq-btn', 'preview-action', t('nav.seq'), { 'aria-label': t('nav.seqAria'), 'data-nav-priority': '6' })],
    ['arp', makeBtn('abdm-arp-btn', 'preview-action', t('nav.arp'), { 'aria-label': t('nav.arpAria'), 'data-nav-priority': '5' })],
    ['chords', makeBtn('abdm-chords-btn', 'preview-action', t('nav.chords'), { 'aria-label': t('nav.chordsAria'), 'data-nav-priority': '4' })],
    ['pads', makeBtn('abdm-pads-btn', 'preview-action', t('nav.pads'), { 'aria-label': t('nav.padsAria'), 'data-nav-priority': '3' })],
    ['deck', makeBtn('abdm-deck-btn', 'preview-action', t('nav.deck'), { 'aria-label': t('nav.deckAria'), 'data-nav-priority': '2' })],
    ['matrix', makeBtn('abdm-matrix-btn', 'preview-action', t('nav.matrix'), { 'aria-label': t('nav.matrixAria'), 'data-nav-priority': '1' })],
  ];
  const [seqBtn, arpBtn, chordsBtn, padsBtn, deckBtn, matrixBtn] = transportBtns.map(([, btn]) => btn);
  rightSlot.append(transportMount, audioBtn, panicBtn, statusSpan, zoomBtn, addBtn, bankMgrBtn, recordBtn, seqBtn, arpBtn, chordsBtn, padsBtn, deckBtn, matrixBtn);

  const setBrandSubtitle = (text) => { const sub = container?.querySelector('.brand-subtitle'); if (sub) sub.textContent = String(text ?? ''); };
  const syncRecording = () => {
    const on = lastState.recording === true;
    const native = lastState.nativeMode === true;
    const disabled = native || (!lastState.audioRunning && !on);
    const n = Math.max(0, Math.floor(Number(lastState.recordingSeconds) || 0));
    const time = `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
    recordBtn.textContent = on ? t('status.recordingWav', { time }) : t('status.recordWav');
    recordBtn.disabled = disabled; recordBtn.setAttribute('aria-disabled', String(disabled));
    recordBtn.setAttribute('aria-pressed', String(on));
    recordBtn.title = on ? recordBtn.textContent : (native ? t('status.recordDisabledNative') : (disabled ? t('status.recordDisabledAudio') : recordBtn.textContent));
    recordBtn.setAttribute('aria-label', recordBtn.title);
  };
  const syncControlLabels = () => {
    panicBtn.textContent = t('status.panicBtn'); panicBtn.setAttribute('aria-label', t('status.panicAria'));
    addBtn.textContent = t('status.addModuleBtn'); addBtn.setAttribute('aria-label', t('status.addModuleAria'));
    zoomBtn.setAttribute('aria-label', t('rack.zoomAria')); zoomBtn.title = t('rack.zoomAria'); syncRecording();
    for (const [key, btn] of transportBtns) { btn.textContent = t(`nav.${key}`); btn.setAttribute('aria-label', t(`nav.${key}Aria`)); }
    bankMgrBtn.textContent = t('nav.bankMgr'); bankMgrBtn.setAttribute('aria-label', t('nav.bankMgrAria'));
    setBrandSubtitle(t('nav.subtitle'));
  };

  const navBar = createSynthNavBar({
    container, locale, menus: buildAbdmMenus(lastState), compactMenuBreakpoint: 1520,
    brand: { title: 'ABDAXModular', subtitle: t('nav.subtitle') }, brandPosition: 'right', rightSlot,
    activeValues: { locale, uiScheme, cabinetSkin: lastState.cabinetSkin },
    aboutDialog: {
      appName: 'ABDAXModular',
      subtitle: 'Virtual Eurorack Modular Synthesizer',
      subtitleEs: 'Sintetizador Modular Eurorack Virtual',
      description: 'Patchable Eurorack modular DSP workstation with WebAudio / WASM & JUCE native audio.',
      descriptionEs: 'Estación modular Eurorack parcheable con motor DSP WebAudio / WASM y audio nativo JUCE.',
      version: '0.1.0-alpha',
      buildNumber: typeof __ABDM_BUILD_ID__ !== 'undefined' ? __ABDM_BUILD_ID__ : 'dev',
      buildDate: typeof __ABDM_BUILD_DATE__ !== 'undefined' ? __ABDM_BUILD_DATE__ : '',
      author: 'ABDSynths', copyright: '© 2026 ABDSynths',
      manifestUrl: 'https://raw.githubusercontent.com/ajabadia/ABDSynths-releases/main/manifests/abdmodular.json',
    },
    onAction: (action, value) => {
      if (action === 'locale' && (value === 'es' || value === 'en')) {
        setLocale(value); callbacks.onLocaleChange?.(value); return;
      }
      if (action === 'uiScheme' && (value === 'dark' || value === 'light')) {
        uiScheme = applyUiScheme(value);
        navBar.setActiveValues({ locale, uiScheme, cabinetSkin: lastState.cabinetSkin });
        callbacks.onSchemeChange?.(uiScheme); return;
      }
      const handlers = {
        initPatch: () => callbacks.onInitPatch?.(),
        loadExample: () => callbacks.onLoadExample?.(value),
        openPatch: () => callbacks.onOpenPatch?.(),
        savePatch: () => callbacks.onSavePatch?.(),
        exportAxp: () => callbacks.onExportAxp?.(),
        exportPd: () => callbacks.onExportPd?.(),
        exportWav: () => callbacks.onExportWav?.(),
        undo: () => callbacks.onUndo?.(),
        redo: () => callbacks.onRedo?.(),
        toggleAB: () => callbacks.onToggleAB?.(),
        copyAB: () => callbacks.onCopyAB?.(),
        settings: () => callbacks.onSettings?.(),
        panic: () => callbacks.onPanic?.(),
        addModule: () => callbacks.onAddModule?.(),
        patchNotes: () => callbacks.onPatchNotes?.(),
        shortcuts: () => callbacks.onShortcuts?.(), noticeLog: () => callbacks.onNoticeLog?.(),
        cabinetSkin: () => callbacks.onCabinetSkin?.(value),
        openSkinManager: () => openSkinManagerModal({ getRackState: callbacks.getRackState }),
        openRouting: () => openRoutingModal({ getRackState: callbacks.getRackState, audioCtrl: document.getElementById('rack-mount')?.__abdmAudioCtrl }),
        axpProfile: () => { const p = value === 'abd_custom' ? 'abd_custom' : 'stock'; window.__abdmAxpProfile = p; lastState.axpProfile = p; try { localStorage.setItem('abdm.axpProfile', p); } catch {} navBar.setMenus(buildAbdmMenus(lastState)); },
        maxVoices: () => { const cap = Math.max(1, Math.min(16, Number(value) || 8)); window.__abdmMaxVoices = cap; lastState.maxPolyVoices = cap; try { localStorage.setItem('abdm.maxPolyVoices', String(cap)); } catch {} const rack = document.getElementById('rack-mount'); for (const m of rack?.__abdmModules || []) { if (m.moduleId !== 'midi_cv') continue; const eff = Math.min(Math.max(1, Math.round(m.params?.voices ?? 1)), cap); rack?.setAttribute('data-poly-voices', String(eff)); rack?.__abdmAudioCtrl?.setParam?.(m.instanceId, 'midi_cv', 'voices', eff); } navBar.setMenus(buildAbdmMenus(lastState)); },
        openBankManager: () => openModularUnifiedBankModal({ getRackState: callbacks.getRackState, onNotice: forwardNotice, locale: getLocale() }),
        importPd: () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.pd'; inp.onchange = async () => { const f = inp.files?.[0]; if (f) openAxpImportConfirmModal({ pdText: await f.text(), specsById: callbacks.getRackState?.()?.specsById, onNotice: (m, sev) => callbacks.onNotice?.(m, sev), onConfirm: (res) => { document.getElementById('rack-mount')?.__abdmLoadPatch?.(JSON.stringify(res.patch)); callbacks.onNotice?.(t('notice.pdImported', { n: res.mappedCount }), 'success'); } }); }; inp.click(); },
        importPch: () => runPchNavbarImport({ getRackState: callbacks.getRackState, onNotice: forwardNotice }),
        importAxp: () => {
          const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.axp,.axs,.xml';
          inp.onchange = async () => {
            const f = inp.files?.[0]; if (!f) return;
            openAxpImportConfirmModal({ xmlText: await f.text(), specsById: callbacks.getRackState?.()?.specsById, onNotice: forwardNotice, onConfirm: (res) => { document.getElementById('rack-mount')?.__abdmLoadPatch?.(JSON.stringify(res.patch)); const extra = res.unsupportedObjects?.length ? t('notice.axpSkipped', { n: res.unsupportedObjects.length }) : ''; callbacks.onNotice?.(`${t('notice.axpImported', { n: res.mappedCount })}${extra}`, 'success'); } });
          }; inp.click();
        },
        toggleNormalled: () => callbacks.onToggleNormalled?.(), toggleCables: () => callbacks.onToggleCables?.(),
        toggleSignalPulse: () => callbacks.onToggleSignalPulse?.(), cableTension: () => callbacks.onCableTension?.(Number(value)),
        toggleSignal: () => callbacks.onToggleSignal?.(value), toggleDiag440: () => callbacks.onToggleDiag440?.(), toggleAudit: () => callbacks.onToggleAudit?.(),
        toggleMinimap: () => callbacks.onToggleMinimap?.(),
        toggleCpuMeter: () => callbacks.onToggleCpuMeter?.(),
        randomizeAll: () => callbacks.onRandomizeAll?.(),
        randomizeModule: () => callbacks.onRandomizeModule?.(value),
        initModule: () => callbacks.onInitModule?.(value),
        duplicateModule: () => callbacks.onDuplicateModule?.(value),
        loadModulePreset: () => callbacks.onLoadModulePreset?.(value),
        saveModulePreset: () => callbacks.onSaveModulePreset?.(value),
        savePatchPreset: () => callbacks.onSavePatchPreset?.(),
        loadPatchPreset: () => callbacks.onLoadPatchPreset?.(),
        saveSelection: () => callbacks.onSaveSelection?.(),
        loadSelection: () => callbacks.onLoadSelection?.(),
      };
      handlers[action]?.();
    },
  });

  const unsubLocale = onLocaleChange((nextLocale) => {
    locale = nextLocale; navBar.setLocale(locale); navBar.setMenus(buildAbdmMenus(lastState)); syncControlLabels();
    navBar.setActiveValues({ locale, uiScheme, cabinetSkin: lastState.cabinetSkin });
  });

  return {
    setSubtitle(text) { setBrandSubtitle(text); },
    setScheme(scheme) { uiScheme = applyUiScheme(scheme); navBar.setActiveValues({ locale, uiScheme, cabinetSkin: lastState.cabinetSkin }); },
    getScheme: () => uiScheme,
    updateState(next) { lastState = { ...lastState, ...next }; if (lastState.zoom) zoomBtn.textContent = String(lastState.zoom); syncRecording(); navBar.setMenus(buildAbdmMenus(lastState)); navBar.setActiveValues({ locale, uiScheme, cabinetSkin: lastState.cabinetSkin }); },
    destroy() { unsubLocale(); navBar.destroy?.(); },
  };
}
