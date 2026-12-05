/**
 * Errores de carga de la sesion: el aviso de fallo ofrece "Ver" y este modulo guarda la lista
 * que abre el Audit Drawer en la pestana de errores. Sin DOM propio: el drawer presta el host.
 */
const MAX = 20;
const entries = [];
let showHandler = null;
let pending = false;

export const recordLoadErrors = (file, errors = []) => {
  const list = (Array.isArray(errors) ? errors : [errors]).map(String);
  const entry = { file: String(file ?? 'patch'), errors: list, at: Date.now() };
  entries.unshift(entry);
  if (entries.length > MAX) entries.length = MAX;
  return entry;
};

export const getLoadErrors = () => entries.slice();
export const clearLoadErrors = () => { entries.length = 0; };

export const onShowLoadErrors = (handler) => {
  showHandler = handler;
  return () => { if (showHandler === handler) showHandler = null; };
};

/** Pide al drawer que muestre los errores; devuelve false si aun no existe y deja el aviso pendiente. */
export const requestShowLoadErrors = () => {
  if (showHandler) { showHandler(); return true; }
  pending = true;
  return false;
};
export const consumePendingShow = () => { const was = pending; pending = false; return was; };

export const renderLoadErrors = (host, { title = '', empty = '' } = {}) => {
  host.replaceChildren();
  if (!entries.length) {
    const p = document.createElement('p');
    p.className = 'abdm-load-errors__empty';
    p.textContent = empty;
    host.append(p);
    return;
  }
  const head = document.createElement('h3');
  head.className = 'abdm-load-errors__title';
  head.textContent = title;
  host.append(head);
  for (const entry of entries) {
    const item = document.createElement('article');
    item.className = 'abdm-load-errors__item';
    item.setAttribute('data-file', entry.file);
    const name = document.createElement('h4');
    name.className = 'abdm-load-errors__file';
    name.textContent = entry.file;
    const list = document.createElement('ul');
    list.className = 'abdm-load-errors__list';
    for (const reason of entry.errors) {
      const li = document.createElement('li');
      li.textContent = reason;
      list.append(li);
    }
    item.append(name, list);
    host.append(item);
  }
};
