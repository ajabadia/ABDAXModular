import { createSynthNavBar } from '@abdsynths/shared/components';
import { getLocale, onLocaleChange, setLocale, t } from '../i18n/abdmI18n.mjs';
import { buildAbdmMenus } from './abdmMenus.mjs';
import { openSkinManagerModal } from './skinManagerModal.mjs';
import { openBankManagerModal } from './bankManagerModal.mjs';
import { openRoutingModal } from './routingModal.mjs';
import { openAxpImportConfirmModal } from './axpImportModal.mjs';
import { attachNavbarOverflow } from './navbarOverflow.mjs';

const COMPACT_BREAKPOINT = 1520;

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
  let locale = getLocale();
  let uiScheme = applyUiScheme(readScheme());
  let isCompact = typeof window !== 'undefined' ? window.innerWidth < COMPACT_BREAKPOINT : false;
  const savedMax = Number(localStorage.getItem('abdm.maxPolyVoices') || 8); window.__abdmMaxVoices = savedMax;
  const savedAxp = localStorage.getItem('abdm.axpProfile') || 'stock'; window.__abdmAxpProfile = savedAxp;
  let lastState = { canUndo: false, canRedo: false, activeSlot: 'A', hasCompareB: false, cabinetSkin: 'moog', showNormalled: true, cablesHidden: false, diag440: false, maxPolyVoices: savedMax, axpProfile: savedAxp };

  const rightSlot = document.createElement('div');
  rightSlot.className = 'abdm-nav-right-controls';

  const makeBtn = (id, cls, text, attrs = {}) => {
    const b = document.createElement('button');
    b.id = id;
    b.className = cls;
    b.type = 'button';
    b.textContent = text;
    for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v);
    return b;
  };
  const audioBtn = makeBtn('audio-toggle-btn', 'preview-toggle', t('status.activateAudio'), { 'aria-pressed': 'false' });
  const panicBtn = makeBtn('panic-btn', 'preview-action', t('status.panicBtn'), { 'aria-label': t('status.panicAria') });
  const statusSpan = document.createElement('span');
  statusSpan.id = 'audio-status';
  statusSpan.className = 'preview-audio-status';
  statusSpan.textContent = t('status.audioOff');
  const addBtn = makeBtn('add-module', 'preview-action', t('status.addModuleBtn'), { 'aria-label': t('status.addModuleAria') });
  addBtn.addEventListener('click', () => callbacks.onAddModule?.());
  const trMount = document.createElement('div');
  trMount.id = 'abdm-transport-mount';
  const seqBtn = makeBtn('abdm-seq-btn', 'preview-action', 'Seq', { 'aria-label': 'Sequencer' });
  const arpBtn = makeBtn('abdm-arp-btn', 'preview-action', 'Arp', { 'aria-label': 'Arpeggiator' });
  const chordsBtn = makeBtn('abdm-chords-btn', 'preview-action', 'Chords', { 'aria-label': 'Chord Memory' });
  const padsBtn = makeBtn('abdm-pads-btn', 'preview-action', '16 Pads', { 'aria-label': '16 Pads' });
  const deckBtn = makeBtn('abdm-deck-btn', 'preview-action', 'Deck', { 'aria-label': 'Performance Deck' });
  const matrixBtn = makeBtn('abdm-matrix-btn', 'preview-action', 'Matrix', { 'aria-label': 'Patchbay Matrix' });
  rightSlot.append(trMount, audioBtn, panicBtn, statusSpan, addBtn, seqBtn, arpBtn, chordsBtn, padsBtn, deckBtn, matrixBtn);
  const cleanupOverflow = attachNavbarOverflow({ navbarEl: container, rightSlot, items: [addBtn, seqBtn, arpBtn, chordsBtn, padsBtn, deckBtn, matrixBtn] });

  const syncControlLabels = () => {
    panicBtn.textContent = t('status.panicBtn');
    panicBtn.setAttribute('aria-label', t('status.panicAria'));
    addBtn.textContent = t('status.addModuleBtn');
    addBtn.setAttribute('aria-label', t('status.addModuleAria'));
  };

  const navBar = createSynthNavBar({
    container,
    locale,
    menus: buildAbdmMenus(isCompact, lastState),
    brand: { title: 'ABDAXModular', subtitle: 'Classic Mono Bass' },
    brandPosition: 'right',
    rightSlot,
    activeValues: { locale, uiScheme, cabinetSkin: lastState.cabinetSkin },
    aboutDialog: { appName: 'ABDAXModular', subtitle: t('status.aboutSubtitle'), version: '0.1.0-alpha' },
    onAction: (action, value) => {
      if (action === 'locale' && (value === 'es' || value === 'en')) {
        setLocale(value);
        callbacks.onLocaleChange?.(value);
        return;
      }
      if (action === 'uiScheme' && (value === 'dark' || value === 'light')) {
        uiScheme = applyUiScheme(value);
        navBar.setActiveValues({ locale, uiScheme, cabinetSkin: lastState.cabinetSkin });
        callbacks.onSchemeChange?.(uiScheme);
        return;
      }
      const handlers = {
        initPatch: () => callbacks.onInitPatch?.(),
        loadExample: () => callbacks.onLoadExample?.(value),
        openPatch: () => callbacks.onOpenPatch?.(),
        savePatch: () => callbacks.onSavePatch?.(),
        exportAxp: () => callbacks.onExportAxp?.(),
        exportPd: () => callbacks.onExportPd?.(),
        undo: () => callbacks.onUndo?.(),
        redo: () => callbacks.onRedo?.(),
        toggleAB: () => callbacks.onToggleAB?.(),
        copyAB: () => callbacks.onCopyAB?.(),
        settings: () => callbacks.onSettings?.(),
        panic: () => callbacks.onPanic?.(),
        addModule: () => callbacks.onAddModule?.(),
        patchNotes: () => callbacks.onPatchNotes?.(),
        shortcuts: () => callbacks.onShortcuts?.(),
        cabinetSkin: () => callbacks.onCabinetSkin?.(value),
        openSkinManager: () => openSkinManagerModal({ getRackState: callbacks.getRackState }),
        openRouting: () => openRoutingModal({ getRackState: callbacks.getRackState, audioCtrl: document.getElementById('rack-mount')?.__abdmAudioCtrl }),
        axpProfile: () => { const p = value === 'abd_custom' ? 'abd_custom' : 'stock'; window.__abdmAxpProfile = p; lastState.axpProfile = p; try { localStorage.setItem('abdm.axpProfile', p); } catch {} navBar.setMenus(buildAbdmMenus(isCompact, lastState)); },
        maxVoices: () => { const cap = Math.max(1, Math.min(16, Number(value) || 8)); window.__abdmMaxVoices = cap; lastState.maxPolyVoices = cap; try { localStorage.setItem('abdm.maxPolyVoices', String(cap)); } catch {} const rack = document.getElementById('rack-mount'); for (const m of rack?.__abdmModules || []) { if (m.moduleId !== 'midi_cv') continue; const eff = Math.min(Math.max(1, Math.round(m.params?.voices ?? 1)), cap); rack?.setAttribute('data-poly-voices', String(eff)); rack?.__abdmAudioCtrl?.setParam?.(m.instanceId, 'midi_cv', 'voices', eff); } navBar.setMenus(buildAbdmMenus(isCompact, lastState)); },
        openBankManager: () => openBankManagerModal({ getRackState: callbacks.getRackState, onNotice: (m) => navBar.setSubtitle(m) }),
        importPd: () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.pd'; inp.onchange = async () => { const f = inp.files?.[0]; if (f) openAxpImportConfirmModal({ pdText: await f.text(), specsById: callbacks.getRackState?.()?.specsById, onNotice: (m) => navBar.setSubtitle(m), onConfirm: (res) => { document.getElementById('rack-mount')?.__abdmLoadPatch?.(JSON.stringify(res.patch)); navBar.setSubtitle(`Pure Data importado: ${res.mappedCount} modulos`); } }); }; inp.click(); },
        importAxp: () => {
          const inp = document.createElement('input');
          inp.type = 'file'; inp.accept = '.axp,.axs,.xml';
          inp.onchange = async () => {
            const f = inp.files?.[0];
            if (!f) return;
            openAxpImportConfirmModal({
              xmlText: await f.text(),
              specsById: callbacks.getRackState?.()?.specsById,
              onNotice: (m) => navBar.setSubtitle(m),
              onConfirm: (res) => {
                document.getElementById('rack-mount')?.__abdmLoadPatch?.(JSON.stringify(res.patch));
                const extra = res.unsupportedObjects?.length ? ` (${res.unsupportedObjects.length} sin equivalencia)` : '';
                navBar.setSubtitle(`Ksoloti importado: ${res.mappedCount} modulos${extra}`);
              },
            });
          };
          inp.click();
        },
        toggleNormalled: () => callbacks.onToggleNormalled?.(),
        toggleCables: () => callbacks.onToggleCables?.(),
        toggleSignalPulse: () => callbacks.onToggleSignalPulse?.(),
        cableTension: () => callbacks.onCableTension?.(Number(value)),
        toggleSignal: () => callbacks.onToggleSignal?.(value),
        toggleDiag440: () => callbacks.onToggleDiag440?.(),
        toggleAudit: () => callbacks.onToggleAudit?.(),
      };
      handlers[action]?.();
    },
  });

  const unsubLocale = onLocaleChange((nextLocale) => {
    locale = nextLocale;
    navBar.setLocale(locale);
    syncControlLabels();
    navBar.setActiveValues({ locale, uiScheme, cabinetSkin: lastState.cabinetSkin });
  });

  const onResize = () => {
    const nextCompact = window.innerWidth < COMPACT_BREAKPOINT;
    if (nextCompact !== isCompact) {
      isCompact = nextCompact;
      navBar.setMenus(buildAbdmMenus(isCompact, lastState));
    }
  };
  window.addEventListener('resize', onResize);

  return {
    setSubtitle(text) {
      const sub = container?.querySelector('.brand-subtitle');
      if (sub) sub.textContent = String(text ?? '');
    },
    setScheme(scheme) {
      uiScheme = applyUiScheme(scheme);
      navBar.setActiveValues({ locale, uiScheme, cabinetSkin: lastState.cabinetSkin });
    },
    getScheme: () => uiScheme,
    updateState(next) {
      lastState = { ...lastState, ...next };
      navBar.setMenus(buildAbdmMenus(isCompact, lastState));
      navBar.setActiveValues({ locale, uiScheme, cabinetSkin: lastState.cabinetSkin });
    },
    destroy() {
      unsubLocale(); cleanupOverflow();
      window.removeEventListener('resize', onResize);
      navBar.destroy?.();
    },
  };
}
