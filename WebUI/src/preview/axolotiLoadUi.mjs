/** Indicador compacto de carga Axoloti (DSP/SDRAM) para la navbar. */
import { estimateAxolotiLoad } from '../io/axolotiLoadEstimator.mjs';
import { t } from '../i18n/abdmI18n.mjs';

const COLORS = {
  ok: 'var(--wf-status-ok)',
  tight: 'var(--wf-status-warning)',
  overload: 'var(--wf-status-error)',
  incompatible: 'var(--mod-ink-muted)',
};

const fmt = (est) => (!est || est.portableCount === 0)
  ? t('rack.axoLoadNone')
  : t('rack.axoLoadValue', { dsp: est.dspPct, sdram: est.sdramMb });

const titleOf = (est) => (!est || est.portableCount === 0)
  ? t('rack.axoLoadNoneTitle')
  : t('rack.axoLoadTitle', { dsp: est.dspPct, sdram: est.sdramMb, limit: est.sdramLimitMb, voices: est.voices, max: est.maxVoicesSafe, portable: est.portableCount });

export function mountAxoLoadIndicator(getState) {
  let el = document.getElementById('rack-axo-load');
  if (!el) {
    const host = document.querySelector('.abdm-nav-right-controls') || document.querySelector('.preview-audio-status')?.parentElement;
    if (!host) return { refresh() {} };
    el = document.createElement('span');
    el.id = 'rack-axo-load';
    el.className = 'rack-axo-load';
    const zoom = host.querySelector('#rack-zoom-btn');
    if (zoom) host.insertBefore(el, zoom); else host.appendChild(el);
  }
  const refresh = () => {
    const { patch, catalog, axpProfile } = getState?.() || {};
    const est = estimateAxolotiLoad({ patch, catalog, axpProfile: axpProfile || window.__abdmAxpProfile || 'stock' });
    el.textContent = fmt(est); el.title = titleOf(est); el.dataset.risk = est.risk;
    el.style.color = COLORS[est.risk] || COLORS.incompatible;
    return est;
  };
  return { refresh };
}