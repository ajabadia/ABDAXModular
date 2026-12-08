/** Medidor de CPU global y por modulo (F3 estilo VCV). Cero overhead cuando esta apagado. */
import { t } from '../i18n/abdmI18n.mjs';

const colorForPct = (pct) => (pct >= 80 ? 'var(--wf-status-error)' : pct >= 45 ? 'var(--wf-status-warning)' : 'var(--wf-status-ok)');

export function mountCpuMeter({ mountEl, getKeyRegistry, getBridge, onToggleChange } = {}) {
  let enabled = false;
  let btn = document.getElementById('rack-cpu-meter');
  if (!btn && typeof document !== 'undefined') {
    const host = document.querySelector('.abdm-nav-right-controls') || document.querySelector('.preview-audio-status')?.parentElement;
    if (host) {
      btn = document.createElement('button');
      btn.id = 'rack-cpu-meter';
      btn.type = 'button';
      btn.className = 'rack-cpu-meter';
      const zoom = host.querySelector('#rack-zoom-btn');
      if (zoom) host.insertBefore(btn, zoom); else host.appendChild(btn);
    }
  }

  const clearBadges = () => {
    for (const el of mountEl?.querySelectorAll?.('.mod-cpu-badge') || []) el.remove();
  };

  const renderBtn = (totalPct = null) => {
    if (!btn) return;
    if (!enabled) {
      btn.textContent = t('rack.cpuOff');
      btn.title = t('rack.cpuOffTitle');
      btn.style.color = 'var(--mod-ink-muted)';
      btn.setAttribute('aria-pressed', 'false');
      return;
    }
    const val = Number.isFinite(totalPct) ? totalPct : 0;
    btn.textContent = t('rack.cpuValue', { pct: val.toFixed(1) });
    btn.title = t('rack.cpuOnTitle', { pct: val.toFixed(1) });
    btn.style.color = colorForPct(val);
    btn.setAttribute('aria-pressed', 'true');
  };

  const setEnabled = (next) => {
    enabled = Boolean(next);
    getBridge?.()?.setCpuMeterEnabled?.(enabled);
    if (!enabled) clearBadges();
    renderBtn(enabled ? 0 : null);
    onToggleChange?.(enabled);
    return enabled;
  };

  const toggle = () => setEnabled(!enabled);
  btn?.addEventListener('click', toggle);

  const update = ({ cpuTotal, cpuNodes } = {}) => {
    if (!enabled) return;
    if (Number.isFinite(cpuTotal)) renderBtn(cpuTotal);
    const reg = getKeyRegistry?.();
    if (!mountEl || !reg || !Array.isArray(cpuNodes)) return;
    for (const item of cpuNodes) {
      const iid = reg.findByKey(item.key);
      if (!iid) continue;
      const chassis = mountEl.querySelector(`.module-chassis[data-instance-id="${iid}"]`);
      const header = chassis?.querySelector('.mod-header');
      if (!header) continue;
      let badge = header.querySelector('.mod-cpu-badge');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'mod-cpu-badge';
        const hp = header.querySelector('.mod-header__hp');
        if (hp) header.insertBefore(badge, hp); else header.appendChild(badge);
      }
      const pct = Number(item.pct) || 0;
      badge.textContent = `${pct.toFixed(1)}%`;
      badge.style.color = colorForPct(pct);
    }
  };

  renderBtn(null);
  return { isEnabled: () => enabled, setEnabled, toggle, update, refreshLabels: () => renderBtn(null) };
}
