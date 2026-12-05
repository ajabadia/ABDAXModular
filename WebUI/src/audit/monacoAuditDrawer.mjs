import './auditDrawer.css';
import * as monaco from 'monaco-editor/editor/editor.api.js';
import 'monaco-editor/language/json/monaco.contribution.js';
import 'monaco-editor/languages/definitions/xml/register.js';
import editorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import jsonWorker from 'monaco-editor/language/json/json.worker.js?worker';
import { onLocaleChange, t } from '../i18n/abdmI18n.mjs';
import { createOverlayFocus } from '@abdsynths/shared/components';
import { buildAuditTabs } from './auditSnapshot.mjs';
import { saveModuleSpecJson } from './specEditorActions.mjs';
import { consumePendingShow, onShowLoadErrors, renderLoadErrors } from './loadErrorsPanel.mjs';

let monacoInitDone = false;
async function ensureMonacoSchema() {
  if (monacoInitDone) return;
  monacoInitDone = true;
  if (typeof self !== 'undefined' && !self.MonacoEnvironment) {
    self.MonacoEnvironment = {
      getWorker: (_, label) => (label === 'json' ? new jsonWorker() : new editorWorker()),
    };
  }
  try {
    const loadS = async (u, m, fb) => { const r = await fetch(u); if (!r.ok) return null; const s = await r.json(); return { uri: s.$id || fb, fileMatch: [m], schema: s }; };
    const list = (await Promise.all([loadS('/specs/schema/module.schema.json', '*module.schema-check.json', 'abdm://module.schema.json'), loadS('/specs/schema/patch.schema.json', '*patch.abdmod.json', 'abdm://patch.schema.json')])).filter(Boolean);
    if (list.length) monaco.languages.json.jsonDefaults.setDiagnosticsOptions({ validate: true, allowComments: false, schemas: list });
  } catch { /* fallback sin esquema remoto */ }
}

const mk = (tag, cls, text = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
};

export async function createMonacoAuditDrawer({ getPatch, getSpecsById, onApplyPatch, onApplySpec, onNotice } = {}) {
  await ensureMonacoSchema();
  const root = mk('aside', 'abdm-audit-drawer');
  root.hidden = true;
  const head = mk('div', 'abdm-audit-head');
  const titleGroup = mk('div', 'abdm-audit-title-group');
  const badge = mk('span', 'abdm-audit-badge', t('auditDrawer.badge'));
  const title = mk('span', 'abdm-audit-title', t('auditDrawer.title'));
  titleGroup.append(badge, title);

  const actions = mk('div', 'abdm-audit-actions');
  const specSel = mk('select', 'abdm-audit-select');
  const applyBtn = mk('button', 'abdm-audit-btn abdm-audit-btn--primary', t('auditDrawer.applyPatch'));
  const saveSpecBtn = mk('button', 'abdm-audit-btn', 'Guardar .module.json');
  const refreshBtn = mk('button', 'abdm-audit-btn', t('auditDrawer.refresh'));
  const copyBtn = mk('button', 'abdm-audit-btn', t('auditDrawer.copy'));
  const closeBtn = mk('button', 'abdm-audit-btn', t('common.close'));
  actions.append(specSel, applyBtn, saveSpecBtn, refreshBtn, copyBtn, closeBtn);
  head.append(titleGroup, actions);

  const tabsBar = mk('div', 'abdm-audit-tabs');
  const editorHost = mk('div', 'abdm-audit-editor');
  const errorsHost = mk('div', 'abdm-audit-errors'); errorsHost.hidden = true;
  const foot = mk('div', 'abdm-audit-foot');
  const statusEl = mk('span');
  const markersEl = mk('span');
  foot.append(statusEl, markersEl);
  root.append(head, tabsBar, errorsHost, editorHost, foot);
  document.body.append(root);

  let activeTab = 'patch';
  let selectedSpecId = '';
  let currentTabs = null;
  let editor = null;
  const models = new Map();

  const monacoTheme = () => (document.documentElement.style.colorScheme === 'light' ? 'vs' : 'vs-dark');

  const syncSpecSelect = () => {
    const specs = [...(getSpecsById?.()?.values?.() ?? [])];
    if (!selectedSpecId && specs[0]) selectedSpecId = specs[0].id;
    specSel.replaceChildren();
    for (const s of specs) {
      const opt = mk('option', '', `${s.id} (${s.metadata.rack.hp}HP)`);
      opt.value = s.id;
      opt.selected = s.id === selectedSpecId;
      specSel.append(opt);
    }
    specSel.hidden = activeTab !== 'spec';
  };

  const getOrCreateModel = (tab) => {
    if (models.has(tab.id)) {
      const existing = models.get(tab.id);
      if (existing.getValue() !== tab.text) existing.setValue(tab.text);
      return existing;
    }
    const model = monaco.editor.createModel(tab.text, tab.lang, monaco.Uri.parse(tab.uri));
    models.set(tab.id, model);
    return model;
  };

  const renderTabButtons = () => {
    tabsBar.replaceChildren();
    const labels = [
      ['patch', 'auditDrawer.tabPatch'],
      ['spec', 'auditDrawer.tabSpec'],
      ['axp', 'auditDrawer.tabAxp'],
      ['pd', 'auditDrawer.tabPd'],
      ['diag', 'auditDrawer.tabDiag'],
      ['errors', 'auditDrawer.tabErrors'],
    ];
    for (const [id, key] of labels) {
      const btn = mk('button', 'abdm-audit-tab', t(key));
      btn.type = 'button';
      btn.toggleAttribute('data-active', id === activeTab);
      btn.addEventListener('click', () => { activeTab = id; refreshContent(); });
      tabsBar.append(btn);
    }
  };

  const refreshContent = () => {
    if (activeTab === 'errors') { renderLoadErrors(errorsHost, { title: t('auditDrawer.tabErrors'), empty: t('noticeLog.empty') }); editorHost.hidden = true; errorsHost.hidden = false; specSel.hidden = true; applyBtn.hidden = true; specSel.hidden = true; saveSpecBtn.hidden = true; renderTabButtons(); return; }
    editorHost.hidden = false; errorsHost.hidden = true;
    const patch = getPatch?.();
    const specsById = getSpecsById?.();
    if (!patch || !specsById) return;
    const snap = buildAuditTabs({ patch, specsById, specId: selectedSpecId });
    currentTabs = snap.tabs;
    selectedSpecId = snap.chosenSpecId;
    const tab = currentTabs.get(activeTab);
    if (!tab) return;

    syncSpecSelect();
    applyBtn.hidden = tab.readOnly;
    saveSpecBtn.hidden = activeTab !== 'spec';
    applyBtn.textContent = activeTab === 'spec' ? 'Aplicar al rack' : t('auditDrawer.applyPatch');
    if (!editor) {
      editor = monaco.editor.create(editorHost, {
        model: getOrCreateModel(tab),
        theme: monacoTheme(),
        automaticLayout: true,
        minimap: { enabled: false },
        fontSize: 12,
        readOnly: tab.readOnly,
        scrollBeyondLastLine: false,
      });
    } else {
      editor.setModel(getOrCreateModel(tab));
      editor.updateOptions({ readOnly: tab.readOnly, theme: monacoTheme() });
    }
    const { diag } = snap;
    statusEl.className = diag.errors.length ? 'abdm-audit-stat--err' : 'abdm-audit-stat--ok';
    statusEl.textContent = `${t('auditDrawer.summary')}: ${diag.moduleCount} mod · ${diag.cableCount} cab · ${diag.errors.length} ${t('auditDrawer.errors')} · ${diag.warnings.length} ${t('auditDrawer.warnings')}`;
    markersEl.textContent = diag.warnings[0] || t('auditDrawer.clean');
    renderTabButtons();
  };

  specSel.addEventListener('change', () => { selectedSpecId = specSel.value; refreshContent(); });
  refreshBtn.addEventListener('click', refreshContent);
  applyBtn.addEventListener('click', () => {
    const val = editor?.getValue();
    if (!val) return;
    if (activeTab === 'spec') {
      const model = editor.getModel();
      const errs = model ? monaco.editor.getModelMarkers({ resource: model.uri }).filter((m) => m.severity === monaco.MarkerSeverity.Error) : [];
      if (errs.length > 0) { onNotice?.(`Error de esquema (${errs[0].message})`); return; }
      onApplySpec?.(val, selectedSpecId);
      refreshContent();
      return;
    }
    onApplyPatch?.(val); onNotice?.(t('auditDrawer.applied')); refreshContent();
  });
  saveSpecBtn.addEventListener('click', () => saveModuleSpecJson({ jsonText: editor?.getValue(), specId: selectedSpecId, onNotice }));
  copyBtn.addEventListener('click', async () => {
    try { await navigator.clipboard?.writeText(editor?.getValue() ?? ''); onNotice?.(t('auditDrawer.copied')); } catch { /* ignore */ }
  });
  const focusContract = createOverlayFocus({ root, body: editorHost, isClosed: () => root.hidden, onEscape: () => close() });
  focusContract.attach();
  focusContract.setInert();
  const close = () => { root.hidden = true; focusContract.setInert(); focusContract.restoreFocus(); };
  const open = () => {
    if (consumePendingShow()) activeTab = 'errors';
    focusContract.rememberTrigger(); root.hidden = false; focusContract.releaseInert(); refreshContent();
    requestAnimationFrame(() => { editor?.layout(); editor?.focus(); });
  };
  closeBtn.addEventListener('click', close);
  const unsubErrors = onShowLoadErrors(() => { activeTab = 'errors'; if (root.hidden) open(); else refreshContent(); });
  const unsubLocale = onLocaleChange(() => {
    badge.textContent = t('auditDrawer.badge'); title.textContent = t('auditDrawer.title');
    applyBtn.textContent = t('auditDrawer.applyPatch'); refreshBtn.textContent = t('auditDrawer.refresh');
    copyBtn.textContent = t('auditDrawer.copy'); closeBtn.textContent = t('common.close');
    if (!root.hidden) refreshContent();
  });

  return {
    open, close, toggle: () => (root.hidden ? open() : close()),
    openSpec: (moduleId) => { activeTab = 'spec'; if (moduleId) selectedSpecId = moduleId; open(); },
    isOpen: () => !root.hidden,
    refreshIfOpen: () => { if (!root.hidden) refreshContent(); },
    destroy: () => { unsubLocale(); unsubErrors(); focusContract.detach(); editor?.dispose(); models.forEach((m) => m.dispose()); root.remove(); },
  };
}
