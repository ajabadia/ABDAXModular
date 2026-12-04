import { createModalDialog } from '@abdsynths/shared/components';
import { serializeAbdmod } from '../io/patchSerializer.mjs';
import { collectBankFacets, createPresetForm, downloadJsonFile, isRackPortable, loadFactoryBankText, loadShowcaseBankText } from './bankModalHelpers.mjs';

const STORAGE_KEY = 'abdm.defaultBank.v1';

const mkBtn = (txt, fn) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn btn-xs btn-outline';
  b.textContent = txt;
  b.addEventListener('click', () => fn(b));
  return b;
};

export async function openBankManagerModal({ getRackState, onNotice } = {}) {
  const api = await import('../io/bankFormat.mjs');
  let bank = null;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) bank = api.parseBank(saved);
  } catch { /* ignore */ }
  if (!bank) bank = api.createBank({ name: 'User Bank', author: 'ABDAXModular', patches: [] });

  const saveLocal = () => {
    try { localStorage.setItem(STORAGE_KEY, api.serializeBank(bank)); } catch { /* ignore */ }
  };

  let query = '';
  let activeCat = '';
  let activeTag = '';
  let onlyFav = false;
  let onlyPort = false;
  let importMode = 'replace';

  const shell = createModalDialog({ title: 'BANCOS (.abdmodbank)', badge: 'BANKS', size: 'lg' });
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;';

  const metaRow = document.createElement('div');
  metaRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:11px;';
  const inCss = 'padding:4px 6px;border-radius:4px;border:1px solid var(--color-panel-border);background:var(--color-panel-bg);color:var(--color-text-main);font-size:11px;';
  const bankNameIn = document.createElement('input');
  bankNameIn.value = bank.metadata?.name || 'User Bank';
  bankNameIn.placeholder = 'Nombre del banco';
  bankNameIn.style.cssText = `${inCss}flex:1;min-width:140px;font-weight:600;`;
  const bankAuthorIn = document.createElement('input');
  bankAuthorIn.value = bank.metadata?.author || 'ABDAXModular';
  bankAuthorIn.placeholder = 'Autor';
  bankAuthorIn.style.cssText = `${inCss}width:120px;`;
  const countEl = document.createElement('span');
  countEl.style.cssText = 'opacity:0.7;margin-left:auto;';

  // Carga un banco empaquetado (fabrica o showcase) sin pasar por el selector de ficheros.
  const loadBuiltIn = async (button, load) => {
    button.disabled = true;
    try {
      bank = api.parseBank(await load());
      activeCat = ''; activeTag = '';
      syncMetaInputs(); saveLocal(); renderAll();
      onNotice?.(`Banco cargado: ${bank.metadata?.name || 'sin nombre'}`);
    } catch (e) { onNotice?.(`Error banco: ${e.message}`); }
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
        onNotice?.(`Fusionados ${incoming.patches.length} presets`);
      } else {
        bank = incoming;
        syncMetaInputs();
        onNotice?.(`Banco cargado: ${bank.metadata?.name || f.name}`);
      }
      saveLocal();
      renderAll();
    } catch (e) { onNotice?.(`Error banco: ${e.message}`); }
    fileIn.value = '';
  });

  metaRow.append(
    bankNameIn, bankAuthorIn,
    mkBtn('Nuevo', () => {
      bank = api.createBank({ name: 'New Bank', author: bankAuthorIn.value.trim() || 'User', patches: [] });
      activeCat = ''; activeTag = '';
      syncMetaInputs(); saveLocal(); renderAll();
    }),
    mkBtn('Abrir', () => { importMode = 'replace'; fileIn.click(); }),
    mkBtn('Fusionar', () => { importMode = 'merge'; fileIn.click(); }),
    mkBtn('Banco de fabrica', (b) => loadBuiltIn(b, loadFactoryBankText)),
    mkBtn('Banco Ksoloti Portable', (b) => loadBuiltIn(b, loadShowcaseBankText)),
    mkBtn('Exportar .abdmodbank', () => {
      const slug = (bank.metadata?.name || 'bank').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      downloadJsonFile(`${slug}.abdmodbank`, api.serializeBank(bank));
    }),
    countEl,
  );

  const filterRow = document.createElement('div');
  filterRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;';
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = 'Buscar preset, categoria o tag...';
  search.style.cssText = `${inCss}flex:1;min-width:150px;`;
  const catSel = document.createElement('select');
  catSel.style.cssText = inCss;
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
        saveLocal(); renderAll();
      },
    });
    formHost.appendChild(form);
  };

  filterRow.append(
    search, catSel,
    mkBtn('Favoritos', (b) => { onlyFav = !onlyFav; b.classList.toggle('is-active', onlyFav); renderList(); }),
    mkBtn('Axoloti', (b) => { onlyPort = !onlyPort; b.classList.toggle('is-active', onlyPort); renderList(); }),
    mkBtn('+ Guardar actual', () => openSaveForm(null)),
  );

  const tagsRow = document.createElement('div');
  tagsRow.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;align-items:center;';
  const list = document.createElement('div');
  list.style.cssText = 'display:flex;flex-direction:column;gap:6px;max-height:46vh;min-height:150px;overflow-y:auto;';

  const renderFacets = () => {
    const { categories, tags } = collectBankFacets(bank);
    catSel.replaceChildren();
    const allOpt = document.createElement('option');
    allOpt.value = ''; allOpt.textContent = 'Todas las categorias';
    catSel.appendChild(allOpt);
    for (const c of categories) {
      const o = document.createElement('option');
      o.value = c; o.textContent = c; o.selected = c === activeCat;
      catSel.appendChild(o);
    }
    tagsRow.replaceChildren();
    tagsRow.hidden = tags.length === 0;
    for (const tag of tags) {
      const b = mkBtn(`#${tag}`, () => { activeTag = activeTag === tag ? '' : tag; renderFacets(); renderList(); });
      b.classList.toggle('is-active', activeTag === tag);
      tagsRow.appendChild(b);
    }
  };

  const renderList = () => {
    list.replaceChildren();
    const items = api.queryBank(bank, { query, category: activeCat || null, tag: activeTag || null, onlyFavorites: onlyFav, onlyPortable: onlyPort });
    countEl.textContent = `${items.length} / ${(bank.patches || []).length}`;
    if (!items.length) {
      const emp = document.createElement('div');
      emp.textContent = 'Sin presets que coincidan.';
      emp.style.cssText = 'padding:16px;text-align:center;opacity:0.6;font-size:12px;';
      list.appendChild(emp);
      return;
    }
    for (const p of items) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:6px;padding:6px 8px;border:1px solid var(--color-panel-border-dim);border-radius:4px;background:var(--color-panel-surface);';
      const info = document.createElement('div');
      info.style.cssText = 'flex:1;font-size:12px;display:flex;flex-direction:column;gap:2px;';
      const title = document.createElement('span');
      title.textContent = `${p.name} [${p.category || 'User'}]${p.axolotiPortable ? ' · AXP' : ''}`;
      info.appendChild(title);
      if (p.tags?.length) {
        const sub = document.createElement('span');
        sub.style.cssText = 'font-size:10px;opacity:0.7;';
        sub.textContent = p.tags.map((t) => `#${t}`).join(' ');
        info.appendChild(sub);
      }
      row.append(
        info,
        mkBtn(p.favorite ? 'Fav *' : 'Fav', () => { bank = api.toggleFavorite(bank, p.id); saveLocal(); renderList(); }),
        mkBtn('Editar', () => openSaveForm(p)),
        mkBtn('Cargar', () => {
          const loader = document.getElementById('rack-mount')?.__abdmLoadPatch;
          if (loader && p.patch) { loader(JSON.stringify(p.patch)); shell.close(); }
        }),
        mkBtn('.abdmod', () => downloadJsonFile(`${p.id}.abdmod`, JSON.stringify(p.patch, null, 2))),
        mkBtn('Quitar', () => { bank = api.removeBankPatch(bank, p.id); saveLocal(); renderAll(); }),
      );
      list.appendChild(row);
    }
  };

  const renderAll = () => { renderFacets(); renderList(); };
  search.addEventListener('input', () => { query = search.value; renderList(); });
  catSel.addEventListener('change', () => { activeCat = catSel.value; renderList(); });
  renderAll();
  wrap.append(fileIn, metaRow, filterRow, tagsRow, formHost, list);
  shell.setContent(wrap);
  shell.open();
}
