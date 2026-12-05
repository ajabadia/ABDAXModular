/**
 * Servicio de avisos: severidad, cola, deduplicacion, auto-ocultado, botones de accion y log de
 * sesion. La zona vive en un contenedor aria-live para que el lector de pantalla anuncie cada aviso.
 * Todo el DOM entra por `doc.createElement`, asi que se puede probar con un documento falso.
 */
import { t } from '../i18n/abdmI18n.mjs';

const SEVERITIES = new Set(['info', 'success', 'warning', 'error']);
const normalize = (severity) => (SEVERITIES.has(severity) ? severity : 'info');

export const createNoticeLog = (limit = 120) => {
  const entries = [];
  return {
    add(entry) {
      entries.push(entry);
      if (entries.length > limit) entries.splice(0, entries.length - limit);
      return entry;
    },
    list: () => entries.slice(),
    clear: () => { entries.length = 0; },
  };
};

export function createNoticeService({ doc = globalThis.document, host, autoHideMs = 4500, maxVisible = 3, now = () => Date.now() } = {}) {
  const log = createNoticeLog();
  const live = [];
  const timers = new Map();
  let seq = 0;

  const root = doc.createElement('div');
  root.className = 'abdm-notices';
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');
  root.setAttribute('aria-atomic', 'false');
  root.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:9000;display:flex;flex-direction:column;gap:6px;max-width:min(560px,90vw);pointer-events:none;';
  (host ?? doc.body).appendChild(root);

  const clearTimer = (id) => { const tm = timers.get(id); if (tm) { clearTimeout(tm); timers.delete(id); } };

  const dismiss = (id) => {
    clearTimer(id);
    const idx = live.findIndex((n) => n.id === id);
    if (idx < 0) return false;
    live.splice(idx, 1);
    render();
    return true;
  };

  const render = () => {
    root.replaceChildren();
    for (const notice of live.slice(-maxVisible)) root.appendChild(renderItem(notice));
  };

  const renderItem = (notice) => {
    const el = doc.createElement('div');
    el.className = `abdm-notice abdm-notice--${notice.severity}`;
    el.setAttribute('data-severity', notice.severity);
    el.setAttribute('data-notice-id', String(notice.id));
    // Los colores viven en preview.css (.abdm-notice): en .mjs no se permiten literales.
    el.style.cssText = 'pointer-events:auto;';

    const text = doc.createElement('span');
    text.className = 'abdm-notice__text';
    text.style.cssText = 'flex:1;';
    text.textContent = notice.count > 1 ? `${notice.message} (x${notice.count})` : notice.message;
    if (notice.details?.length) {
      const list = doc.createElement('ul');
      list.className = 'abdm-notice__detail';
      list.style.cssText = 'margin:2px 0 0;padding-left:16px;max-height:120px;overflow:auto;font-size:11px;';
      for (const item of notice.details) { const li = doc.createElement('li'); li.textContent = item; list.appendChild(li); }
      text.appendChild(list);
    }
    el.appendChild(text);

    for (const action of notice.actions ?? []) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = `abdm-notice__action abdm-notice__action--${action.id}`;
      btn.textContent = action.label;
      btn.addEventListener('click', () => { action.run?.(); if (action.dismiss !== false) dismiss(notice.id); });
      el.appendChild(btn);
    }

    const close = doc.createElement('button');
    close.type = 'button';
    close.className = 'abdm-notice__close';
    close.setAttribute('aria-label', t('notice.dismiss'));
    close.textContent = 'x';
    close.addEventListener('click', () => dismiss(notice.id));
    el.appendChild(close);
    return el;
  };

  const schedule = (notice) => {
    if (notice.sticky) return;
    timers.set(notice.id, setTimeout(() => dismiss(notice.id), autoHideMs));
  };

  // El detalle entra en la clave: dos fallos con el mismo titular pero distinta lista son avisos
  // distintos, y reutilizar el primero ensenaria errores que no son los del ultimo intento.
  const keyOf = (notice) => `${notice.severity}|${notice.message}|${(notice.actions ?? []).map((a) => a.id).join(',')}|${JSON.stringify(notice.details ?? [])}`;

  const push = ({ severity = 'info', message = '', details = [], actions = [], sticky = severity === 'error' } = {}) => {
    if (!message) return null;
    const sev = normalize(severity);
    const key = keyOf({ severity: sev, message, actions, details });
    const existing = live.find((n) => n.key === key);
    if (existing) {
      // Dedupe: el mismo aviso repetido sube el contador en vez de apilar copias.
      existing.count += 1;
      log.add({ id: existing.id, at: now(), severity: existing.severity, message: existing.message, actions: (existing.actions ?? []).map((a) => a.id), repeat: true });
      clearTimer(existing.id);
      schedule(existing);
      render();
      return existing;
    }
    const notice = { id: ++seq, key, severity: sev, message, details, actions, sticky, count: 1, at: now() };
    live.push(notice);
    if (live.length > maxVisible) live.shift();
    log.add({ id: notice.id, at: notice.at, severity: sev, message, actions: actions.map((a) => a.id) });
    schedule(notice);
    render();
    return notice;
  };

  /**
   * Solo log: canal unico de los avisos que ya se ven en la pill de la navbar (bancos, importaciones
   * AXP/PD, exports). No crea toast, asi que el mensaje nunca aparece dos veces en pantalla.
   */
  const record = (message, severity = 'info') => {
    if (!message) return null;
    return log.add({ id: 0, at: now(), severity: normalize(severity), message, actions: [] });
  };

  /** Falla de carga: fichero, primera razon del validador y el resto dentro del propio aviso. */
  const reportLoadFailure = (file, errors = [], { onView } = {}) => {
    const list = (Array.isArray(errors) ? errors : [errors]).map(String);
    const [reason = t('notice.unknownReason'), ...rest] = list;
    const suffix = rest.length ? ` ${t(rest.length === 1 ? 'notice.moreErrorsOne' : 'notice.moreErrors', { n: rest.length })}` : '';
    const actions = onView ? [{ id: 'view', label: t('notice.view'), run: onView }] : [];
    return push({ severity: 'error', message: `${t('notice.loadError', { file, reason })}${suffix}`, details: rest, sticky: true, actions });
  };

  return {
    push,
    record,
    reportLoadFailure,
    list: () => live.slice(),
    getLog: () => log.list(),
    clearLog: () => log.clear(),
    getRoot: () => root,
    destroy: () => { timers.forEach((tm) => clearTimeout(tm)); timers.clear(); live.length = 0; root.remove?.(); },
  };
}
