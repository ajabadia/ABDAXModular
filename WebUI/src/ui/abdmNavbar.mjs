import { createSynthNavBar } from '@abdsynths/shared/components';
import { buildAbdmMenus } from './abdmMenus.mjs';

const COMPACT_BREAKPOINT = 1280;

const readLocale = () => {
  try {
    const saved = localStorage.getItem('abdsynths.locale');
    if (saved === 'es' || saved === 'en') return saved;
  } catch { /* ignore */ }
  return 'es';
};

const readScheme = () => {
  try {
    const saved = localStorage.getItem('color-scheme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* ignore */ }
  return 'dark';
};

const applyScheme = (scheme) => {
  const mode = scheme === 'light' ? 'light' : 'dark';
  const theme = mode === 'light' ? 'ms2000-light' : 'ms2000';
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.style.colorScheme = mode;
  document.body?.setAttribute('data-theme', theme);
  try { localStorage.setItem('color-scheme', mode); } catch { /* ignore */ }
};

export function mountAbdmNavbar(container, callbacks = {}) {
  let locale = readLocale();
  let uiScheme = readScheme();
  let isCompact = typeof window !== 'undefined' ? window.innerWidth < COMPACT_BREAKPOINT : false;
  let lastState = { canUndo: false, canRedo: false, activeSlot: 'A', hasCompareB: false, cabinetSkin: 'moog', showNormalled: true, cablesHidden: false, diag440: false };

  applyScheme(uiScheme);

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
  const audioBtn = makeBtn('audio-toggle-btn', 'preview-toggle', 'Activar Audio', { 'aria-pressed': 'false' });
  const panicBtn = makeBtn('panic-btn', 'preview-action', 'Panic', { 'aria-label': 'Silenciar notas (Escape)' });
  const statusSpan = document.createElement('span');
  statusSpan.id = 'audio-status';
  statusSpan.className = 'preview-audio-status';
  statusSpan.textContent = 'Audio: OFF';
  const addBtn = makeBtn('add-module', 'preview-action', '+ Modulo', { 'aria-label': 'Anadir modulo' });
  addBtn.addEventListener('click', () => callbacks.onAddModule?.());
  rightSlot.append(audioBtn, panicBtn, statusSpan, addBtn);

  const navBar = createSynthNavBar({
    container,
    locale,
    menus: buildAbdmMenus(isCompact, lastState),
    brand: { title: 'ABDAXModular', subtitle: 'Classic Mono Bass' },
    brandPosition: 'right',
    rightSlot,
    activeValues: { locale, uiScheme, cabinetSkin: lastState.cabinetSkin },
    aboutDialog: {
      appName: 'ABDAXModular',
      subtitle: 'Virtual Eurorack Modular Synthesizer',
      version: '0.1.0-alpha',
    },
    onAction: (action, value) => {
      if (action === 'locale' && (value === 'es' || value === 'en')) {
        locale = value;
        try { localStorage.setItem('abdsynths.locale', locale); } catch { /* ignore */ }
        navBar.setLocale(locale);
        navBar.setActiveValues({ locale, uiScheme, cabinetSkin: lastState.cabinetSkin });
        return;
      }
      if (action === 'uiScheme' && (value === 'dark' || value === 'light')) {
        uiScheme = value;
        applyScheme(uiScheme);
        navBar.setActiveValues({ locale, uiScheme, cabinetSkin: lastState.cabinetSkin });
        return;
      }
      const handlers = {
        initPatch: () => callbacks.onInitPatch?.(),
        openPatch: () => callbacks.onOpenPatch?.(),
        savePatch: () => callbacks.onSavePatch?.(),
        exportAxp: () => callbacks.onExportAxp?.(),
        exportPd: () => callbacks.onExportPd?.(),
        undo: () => callbacks.onUndo?.(),
        redo: () => callbacks.onRedo?.(),
        toggleAB: () => callbacks.onToggleAB?.(),
        copyAB: () => callbacks.onCopyAB?.(),
        panic: () => callbacks.onPanic?.(),
        addModule: () => callbacks.onAddModule?.(),
        cabinetSkin: () => callbacks.onCabinetSkin?.(value),
        toggleNormalled: () => callbacks.onToggleNormalled?.(),
        toggleCables: () => callbacks.onToggleCables?.(),
        toggleDiag440: () => callbacks.onToggleDiag440?.(),
      };
      handlers[action]?.();
    },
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
    updateState(next) {
      lastState = { ...lastState, ...next };
      navBar.setMenus(buildAbdmMenus(isCompact, lastState));
      navBar.setActiveValues({ locale, uiScheme, cabinetSkin: lastState.cabinetSkin });
    },
    destroy() {
      window.removeEventListener('resize', onResize);
      navBar.destroy?.();
    },
  };
}
