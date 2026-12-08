import { t } from '../i18n/abdmI18n.mjs';

export const BANK_CATEGORIES = ['User', 'Bass', 'Lead', 'Pad', 'Pluck', 'Perc', 'FX', 'Seq', 'Drone'];
// Relativas al index.html para funcionar en vite dev, preview estatico y builds empaquetados.
export const FACTORY_BANK_URL = './specs/fixtures/factory_essentials.abdmodbank';
export const SHOWCASE_BANK_URL = './specs/fixtures/ksoloti_portable_showcase.abdmodbank';
export const MUTABLE_BANK_URL = './specs/fixtures/mutable_showcase.abdmodbank';

/** Descarga un banco copiado a dist/specs/fixtures para cargarlo sin elegir fichero. */
export async function loadBankText(url, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') throw new Error('fetch no disponible en este entorno');
  const response = await fetchImpl(url);
  if (!response?.ok) throw new Error(`banco no disponible (${response?.status ?? 'sin respuesta'})`);
  return response.text();
}

/** Banco de fabrica (10 patches, mezcla portables y desktop_only). */
export const loadFactoryBankText = (fetchImpl) => loadBankText(FACTORY_BANK_URL, fetchImpl);

/** Coleccion 100 % portable de las oleadas 15-19 (5 patches Axoloti/Ksoloti). */
export const loadShowcaseBankText = (fetchImpl) => loadBankText(SHOWCASE_BANK_URL, fetchImpl);

/** Coleccion de 6 patches para modulos Mutable Instruments y recientes ABD. */
export const loadMutableShowcaseBankText = (fetchImpl) => loadBankText(MUTABLE_BANK_URL, fetchImpl);

/** Aviso de banco traducido (kind: error | loadedMemory | loaded | merged | saved). */
export const bankNotice = (kind, params = {}) => t(`bank.${kind}`, { ...params, name: params.name || t('bank.unnamed') });

export function collectBankFacets(bank) {
  const cats = new Set();
  const tags = new Set();
  for (const p of bank?.patches ?? []) {
    if (p.category) cats.add(p.category);
    for (const t of p.tags ?? []) if (t) tags.add(t);
  }
  return {
    categories: [...cats].sort((a, b) => a.localeCompare(b)),
    tags: [...tags].sort((a, b) => a.localeCompare(b)),
  };
}

export function parseTagsCsv(raw) {
  return [...new Set(String(raw || '').split(',').map((s) => s.trim()).filter(Boolean))];
}

export function downloadJsonFile(filename, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function isRackPortable(modules, specsById) {
  return (modules ?? []).every((m) => {
    const sp = typeof specsById?.get === 'function' ? specsById.get(m.moduleId) : specsById?.[m.moduleId];
    return sp?.export?.profile !== 'desktop_only';
  });
}

export function createPresetForm({ initial = {}, onSubmit, onCancel }) {
  const box = document.createElement('div');
  box.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:8px;border:1px solid var(--color-panel-border);border-radius:4px;background:var(--color-panel-surface);';
  const inputCss = 'padding:4px 6px;border-radius:4px;border:1px solid var(--color-panel-border);background:var(--color-panel-bg);color:var(--color-text-main);font-size:11px;';

  const nameIn = document.createElement('input');
  nameIn.type = 'text';
  nameIn.placeholder = t('bank.presetName');
  nameIn.value = initial.name || 'My Rack Patch';
  nameIn.style.cssText = `${inputCss}flex:1;min-width:130px;`;

  const catSel = document.createElement('select');
  catSel.style.cssText = inputCss;
  const allCats = [...new Set([...BANK_CATEGORIES, ...(initial.category ? [initial.category] : [])])];
  for (const c of allCats) {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    opt.selected = c === (initial.category || 'User');
    catSel.appendChild(opt);
  }

  const tagsIn = document.createElement('input');
  tagsIn.type = 'text';
  tagsIn.placeholder = t('bank.presetTags');
  tagsIn.value = (initial.tags || []).join(', ');
  tagsIn.style.cssText = `${inputCss}flex:1;min-width:130px;`;

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn btn-xs btn-primary';
  saveBtn.textContent = t('bank.formSave');
  saveBtn.addEventListener('click', () => {
    const name = nameIn.value.trim();
    if (!name) return;
    onSubmit?.({ name, category: catSel.value || 'User', tags: parseTagsCsv(tagsIn.value) });
  });

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn btn-xs btn-outline';
  cancelBtn.textContent = t('bank.formCancel');
  cancelBtn.addEventListener('click', () => onCancel?.());

  box.append(nameIn, catSel, tagsIn, saveBtn, cancelBtn);
  return box;
}
