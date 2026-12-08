import { createModalDialog } from '@abdsynths/shared/components';
import { serializeAbdmod } from '../io/patchSerializer.mjs';
import { bankNotice, createPresetForm, downloadJsonFile, isRackPortable, loadFactoryBankText, loadMutableShowcaseBankText, loadShowcaseBankText } from './bankModalHelpers.mjs';
import { bankBtn as mkBtn, createBankList } from './bankModalList.mjs';
import { t } from '../i18n/abdmI18n.mjs';

const STORAGE_KEY = 'abdm.defaultBank.v1';

export async function openBankManagerModal({ getRackState, onNotice, initialBank, persistInitial = true } = {}) {
  const api = await import('../io/bankFormat.mjs');
  let bank = null;
  let fromInitial = false;
  if (typeof initialBank === 'function') {
    // Carga directa desde el menu File o un drop: banco empaquetado, sin dialogo de fichero.
    try { bank = api.parseBank(await initialBank()); fromInitial = Boolean(bank); } catch (e) { onNotice?.(bankNotice('error', { reason: e.message }), 'error'); }
  }
  try {
    if (!bank) {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) bank = api.parseBank(saved);
    }
  } catch { /* ignore */ }
  const preloaded = Boolean(bank);
  if (!bank) bank = api.createBank({ name: 'User Bank', author: 'ABDAXModular', patches: [] });

  const saveLocal = () => {
    try { localStorage.setItem(STORAGE_KEY, api.serializeBank(bank)); } catch { /* ignore */ }
  };
  // `persistInitial: false` deja el banco en memoria hasta que el usuario lo confirme
  // (o lo edite), para que un drop no pise el banco guardado sin avisar.
  const pendingSave = preloaded && fromInitial && !persistInitial;
  if (preloaded) {
    if (persistInitial) saveLocal();
    const label = bank.metadata?.name;
    if (fromInitial || persistInitial) onNotice?.(bankNotice(pendingSave ? 'loadedMemory' : 'loaded', { name: label }));
  }

  let importMode = 'replace';

  const shell = createModalDialog({ title: t('bank.title'), badge: t('bank.badge'), size: 'lg' });
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;';

  const metaRow = document.createElement('div');
  metaRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:11px;';
  const inCss = 'padding:4px 6px;border-radius:4px;border:1px solid var(--color-panel-border);background:var(--color-panel-bg);color:var(--color-text-main);font-size:11px;';
  const bankNameIn = document.createElement('input');
  bankNameIn.value = bank.metadata?.name || 'User Bank';
  bankNameIn.placeholder = t('bank.namePlaceholder');
  bankNameIn.style.cssText = `${inCss}flex:1;min-width:140px;font-weight:600;`;
  const bankAuthorIn = document.createElement('input');
  bankAuthorIn.value = bank.metadata?.author || 'ABDAXModular';
  bankAuthorIn.placeholder = t('bank.authorPlaceholder');
  bankAuthorIn.style.cssText = `${inCss}width:120px;`;

  // Carga un banco empaquetado (fabrica o showcase) sin pasar por el selector de ficheros.
  const loadBuiltIn = async (button, load) => {
    button.disabled = true;
    try {
      bank = api.parseBank(await load());
      view.filters.category = ''; view.filters.tag = '';
      syncMetaInputs(); saveLocal(); view.renderAll();
      onNotice?.(bankNotice('loaded', { name: bank.metadata?.name }));
    } catch (e) { onNotice?.(bankNotice('error', { reason: e.message }), 'error'); }
    button.disabled = false;
  };

  const syncMetaInputs = () => {
    bankNameIn.value = bank.metadata?.name || 'User Bank';
    bankAuthorIn.value = bank.metadata?.author || 'ABDAXModular';
  };
  const onMetaEdit = () => {
    bank.metadata = { ...(bank.metadata || {}), name: bankNameIn.value.trim() || 'User Bank', author: bankAuthorIn.value.trim() || 'User', modifiedAt: new Date().toISOString() };
    saveLocal();
  };
  bankNameIn.addEventListener('change', onMetaEdit);
  bankAuthorIn.addEventListener('change', onMetaEdit);

  const fileIn = document.createElement('input');
  fileIn.type = 'file';
  fileIn.accept = '.abdmodbank,.json';
  fileIn.hidden = true;
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files?.[0];
    if (!f) return;
    try {
      const incoming = api.parseBank(await f.text());
      if (importMode === 'merge') {
        for (const p of incoming.patches) bank = api.upsertBankPatch(bank, p, { axolotiPortable: p.axolotiPortable });
        onNotice?.(bankNotice('merged', { n: incoming.patches.length }));
      } else {
        bank = incoming;
        syncMetaInputs();
        onNotice?.(bankNotice('loaded', { name: bank.metadata?.name || f.name }));
      }
      saveLocal();
      view.renderAll();
    } catch (e) { onNotice?.(bankNotice('error', { reason: e.message }), 'error'); }
    fileIn.value = '';
  });

  // Solo aparece cuando el banco llego de fuera y aun no se ha guardado.
  const saveDefaultBtn = pendingSave ? [mkBtn(t('bank.saveDefault'), () => {
    saveLocal();
    onNotice?.(bankNotice('saved', { name: bank.metadata?.name }));
  })] : [];

  const view = createBankList({
    api,
    getBank: () => bank,
    onAction: (kind, p) => {
      if (kind === 'favorite') { bank = api.toggleFavorite(bank, p.id); saveLocal(); view.renderList(); }
      else if (kind === 'edit') openSaveForm(p);
      else if (kind === 'export') downloadJsonFile(`${p.id}.abdmod`, JSON.stringify(p.patch, null, 2));
      else if (kind === 'remove') { bank = api.removeBankPatch(bank, p.id); saveLocal(); view.renderAll(); }
      else if (kind === 'load') {
        const loader = document.getElementById('rack-mount')?.__abdmLoadPatch;
        if (loader && p.patch) { loader(JSON.stringify(p.patch)); shell.close(); }
      }
    },
  });

  metaRow.append(
    bankNameIn, bankAuthorIn,
    mkBtn(t('bank.newBank'), () => {
      bank = api.createBank({ name: 'New Bank', author: bankAuthorIn.value.trim() || 'User', patches: [] });
      view.filters.category = ''; view.filters.tag = '';
      syncMetaInputs(); saveLocal(); view.renderAll();
    }),
    mkBtn(t('bank.open'), () => { importMode = 'replace'; fileIn.click(); }),
    mkBtn(t('bank.merge'), () => { importMode = 'merge'; fileIn.click(); }),
    ...saveDefaultBtn,
    mkBtn(t('bank.factory'), (b) => loadBuiltIn(b, loadFactoryBankText)),
    mkBtn(t('bank.portable'), (b) => loadBuiltIn(b, loadShowcaseBankText)),
    mkBtn(t('bank.mutable'), (b) => loadBuiltIn(b, loadMutableShowcaseBankText)),
    mkBtn(t('bank.exportBank'), () => {
      const slug = (bank.metadata?.name || 'bank').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      downloadJsonFile(`${slug}.abdmodbank`, api.serializeBank(bank));
    }),
    view.countEl,
  );

  const filterRow = document.createElement('div');
  filterRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;';
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = t('bank.searchPlaceholder');
  search.style.cssText = `${inCss}flex:1;min-width:150px;`;
  const formHost = document.createElement('div');

  const openSaveForm = (existing = null) => {
    formHost.replaceChildren();
    const st = getRackState?.();
    if (!existing && !st?.modules) return;
    const form = createPresetForm({
      initial: existing ? { name: existing.name, category: existing.category, tags: existing.tags } : { name: 'My Rack Patch', category: 'User', tags: [] },
      onCancel: () => formHost.replaceChildren(),
      onSubmit: ({ name, category, tags }) => {
        if (existing) {
          bank = api.upsertBankPatch(bank, { ...existing, name }, { category, tags, favorite: existing.favorite, axolotiPortable: existing.axolotiPortable });
        } else {
          const patch = serializeAbdmod({ metadata: { name }, modules: st.modules, cables: st.cables, macros: st.macroMap });
          bank = api.upsertBankPatch(bank, patch, { category, tags, axolotiPortable: isRackPortable(st.modules, st.specsById) });
        }
        formHost.replaceChildren();
        saveLocal(); view.renderAll();
      },
    });
    formHost.appendChild(form);
  };

  filterRow.append(
    search, view.catSelect,
    mkBtn(t('bank.favorites'), (b) => { view.filters.onlyFavorites = !view.filters.onlyFavorites; b.classList.toggle('is-active', view.filters.onlyFavorites); view.renderList(); }),
    mkBtn(t('bank.axoloti'), (b) => { view.filters.onlyPortable = !view.filters.onlyPortable; b.classList.toggle('is-active', view.filters.onlyPortable); view.renderList(); }),
    mkBtn(t('bank.saveCurrent'), () => openSaveForm(null)),
  );

  search.addEventListener('input', () => { view.filters.query = search.value; view.renderList(); });
  view.catSelect.addEventListener('change', () => { view.filters.category = view.catSelect.value; view.renderList(); });
  view.renderAll();
  wrap.append(fileIn, metaRow, filterRow, view.tagsRow, formHost, view.list);
  shell.setContent(wrap);
  shell.open();
}
