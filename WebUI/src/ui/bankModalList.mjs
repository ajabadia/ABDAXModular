// Vista del gestor de bancos: filtros, facets (categorias/tags) y filas de preset. No guarda
// estado de negocio: pide el banco actual y delega cada accion de fila en `onAction`.
import { t } from '../i18n/abdmI18n.mjs';
import { collectBankFacets } from './bankModalHelpers.mjs';

export const bankBtn = (txt, fn) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn btn-xs btn-outline';
  b.textContent = txt;
  b.addEventListener('click', () => fn(b));
  return b;
};

export function createBankList({ api, getBank, onAction } = {}) {
  const list = document.createElement('div');
  list.style.cssText = 'display:flex;flex-direction:column;gap:6px;max-height:46vh;min-height:150px;overflow-y:auto;';
  const tagsRow = document.createElement('div');
  tagsRow.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;align-items:center;';
  const catSelect = document.createElement('select');
  catSelect.style.cssText = 'padding:4px 6px;border-radius:4px;border:1px solid var(--color-panel-border);background:var(--color-panel-bg);color:var(--color-text-main);font-size:11px;';
  const countEl = document.createElement('span');
  countEl.style.cssText = 'opacity:0.7;margin-left:auto;';
  const filters = { query: '', category: '', tag: '', onlyFavorites: false, onlyPortable: false };

  const renderFacets = () => {
    const { categories, tags } = collectBankFacets(getBank?.());
    catSelect.replaceChildren();
    const allOpt = document.createElement('option');
    allOpt.value = ''; allOpt.textContent = t('bank.allCategories');
    catSelect.appendChild(allOpt);
    for (const c of categories) {
      const o = document.createElement('option');
      o.value = c; o.textContent = c; o.selected = c === filters.category;
      catSelect.appendChild(o);
    }
    tagsRow.replaceChildren();
    tagsRow.hidden = tags.length === 0;
    for (const tag of tags) {
      const b = bankBtn(`#${tag}`, () => { filters.tag = filters.tag === tag ? '' : tag; renderFacets(); renderList(); });
      b.classList.toggle('is-active', filters.tag === tag);
      tagsRow.appendChild(b);
    }
  };

  const renderList = () => {
    const bank = getBank?.();
    list.replaceChildren();
    const items = api.queryBank(bank, {
      query: filters.query, category: filters.category || null, tag: filters.tag || null,
      onlyFavorites: filters.onlyFavorites, onlyPortable: filters.onlyPortable,
    });
    countEl.textContent = `${items.length} / ${(bank.patches || []).length}`;
    if (!items.length) {
      const emp = document.createElement('div');
      emp.textContent = t('bank.empty');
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
        sub.textContent = p.tags.map((tag) => `#${tag}`).join(' ');
        info.appendChild(sub);
      }
      row.append(
        info,
        bankBtn(p.favorite ? t('bank.favOn') : t('bank.fav'), () => onAction?.('favorite', p)),
        bankBtn(t('bank.edit'), () => onAction?.('edit', p)),
        bankBtn(t('bank.load'), () => onAction?.('load', p)),
        bankBtn('.abdmod', () => onAction?.('export', p)),
        bankBtn(t('bank.remove'), () => onAction?.('remove', p)),
      );
      list.appendChild(row);
    }
  };

  return { list, tagsRow, catSelect, countEl, filters, renderFacets, renderList, renderAll: () => { renderFacets(); renderList(); } };
}
