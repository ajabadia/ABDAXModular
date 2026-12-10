import { formatSignalState } from './signalProbeFormat.mjs';

const SELECTOR = '[data-jack-id],.cable-path[data-cable-id]';
const SHOW_DELAY = 120;
const HIDE_DELAY = 80;
const TYPE_LABELS = { audio: 'Audio', cv: 'CV', gate: 'Gate', trig: 'Trig' };

const findTarget = (node, mountEl) => {
  const el = node?.closest?.(SELECTOR);
  return el && mountEl.contains(el) ? el : null;
};
const keyForTarget = (el) => el?.hasAttribute('data-cable-id') ? `cable:${el.getAttribute('data-cable-id')}` : `jack:${el?.getAttribute('data-jack-id') ?? ''}:${el?.getAttribute('data-jack-direction') ?? 'in'}`;
const splitJackId = (jackId) => { const at = String(jackId || '').indexOf('.'); return at < 0 ? ['', ''] : [jackId.slice(0, at), jackId.slice(at + 1)]; };
const specFor = (mountEl, instanceId) => {
  const inst = (mountEl.__abdmModules ?? []).find((m) => m.instanceId === instanceId);
  return inst ? mountEl.__abdmSpecsById?.get(inst.moduleId) : null;
};

function row(key, value, live = false) {
  const r = document.createElement('div'); r.className = 'abd-kit-tt-row';
  const k = document.createElement('span'); k.className = 'abd-kit-tt-key'; k.textContent = key;
  const v = document.createElement('span'); v.className = live ? 'abd-kit-tt-live-val' : 'abd-kit-tt-val'; v.textContent = value;
  r.append(k, v); return r;
}

function jackTarget(el, mountEl) {
  const jackId = el.getAttribute('data-jack-id') || ''; const [instanceId, portId] = splitJackId(jackId);
  const direction = el.getAttribute('data-jack-direction') === 'out' ? 'out' : 'in';
  const spec = specFor(mountEl, instanceId); const port = (spec?.ports ?? []).find((p) => p.id === portId && p.direction === direction) ?? (spec?.ports ?? []).find((p) => p.id === portId);
  return { kind: 'jack', instanceId, portId, direction, type: el.getAttribute('data-port-type') || port?.type || 'audio', name: jackId, label: port?.label || portId };
}

function cableTarget(el, mountEl) {
  const cableId = el.getAttribute('data-cable-id') || ''; const mgr = mountEl.__abdmCableManager;
  const cable = mgr?.cables?.get?.(cableId) ?? (mgr?.cablesArray ?? []).find((c) => c.id === cableId);
  const fromId = cable?.fromId ?? (cable ? `${cable.from.instance}.${cable.from.port}` : ''); const [instanceId, portId] = splitJackId(fromId);
  const spec = specFor(mountEl, instanceId); const port = (spec?.ports ?? []).find((p) => p.id === portId && p.direction === 'out');
  return { kind: 'cable', instanceId, portId, direction: 'out', type: mgr?.portTypes?.get?.(fromId) || port?.type || 'audio', name: cableId, label: port?.label || portId || cableId };
}

function resolveTarget(el, mountEl) { return el.hasAttribute('data-cable-id') ? cableTarget(el, mountEl) : jackTarget(el, mountEl); }

function renderTooltip(el, target, { snapshot, audioRunning }) {
  if (!target) return;
  const type = String(target.type || 'audio').toLowerCase(); const portKey = `${target.portId ?? ''} ${target.label ?? ''}`.toLowerCase(); const unit = type === 'audio' ? 'dBFS' : type === 'gate' || type === 'trig' ? '0/1' : /\bhz\b|freq|frequency/.test(portKey) ? 'Hz' : 'V';
  const state = formatSignalState({ snapshot, audioRunning, type, unit, portId: target.portId, label: target.label });
  const head = document.createElement('div'); head.className = 'abd-kit-tt-head'; head.textContent = `${target.name || target.instanceId + '.' + target.portId} · ${TYPE_LABELS[type] || type}`;
  const divider = document.createElement('div'); divider.className = 'abd-kit-tt-divider';
  el.replaceChildren(head, divider, row('Value', state.value, true), row('Type', TYPE_LABELS[type] || type), row('Direction', target.direction === 'out' ? 'OUT' : 'IN'), row('Channels', state.channels === 1 ? '[1 ch]' : `[POLY ${state.channels} ch]`), row('State', state.state === 'live' ? 'LIVE' : 'NO SIGNAL'));
  el.dataset.signalState = state.state; el.classList.add('is-visible');
}

function position(el, x, y) { const pad = 12; const r = el.getBoundingClientRect(); const w = r.width || 220; const h = r.height || 120; let left = x + pad; let top = y + pad; if (left + w > window.innerWidth - 8) left = x - w - pad; if (top + h > window.innerHeight - 8) top = y - h - pad; el.style.left = `${Math.max(6, left)}px`; el.style.top = `${Math.max(6, top)}px`; }

export function mountSignalProbeTooltip({ mountEl, audioCtrl } = {}) {
  if (!mountEl || typeof document === 'undefined') return { clearTarget() {}, destroy() {} };
  const el = document.createElement('div'); el.className = 'abd-kit-tooltip signal-probe-tooltip'; el.setAttribute('role', 'tooltip'); document.body.appendChild(el);
  let activeKey = ''; let target = null; let shown = false; let showTimer = 0; let hideTimer = 0; let pointer = { x: 0, y: 0 };
  const clearTimers = () => { if (showTimer) clearTimeout(showTimer); if (hideTimer) clearTimeout(hideTimer); showTimer = 0; hideTimer = 0; };
  const render = () => renderTooltip(el, target, { snapshot: audioCtrl?.readSignalProbe?.() ?? audioCtrl?.bridge?.readSignalProbe?.() ?? null, audioRunning: audioCtrl?.isRunning?.() ?? true });
  const applyTarget = () => { if (!target?.instanceId || !target.portId) { clearTarget(); return; } if (audioCtrl?.setSignalProbeTarget) audioCtrl.setSignalProbeTarget(target.instanceId, target.portId, target.direction); else audioCtrl?.bridge?.setSignalProbeTarget?.(target.instanceKey ?? 0, target.portIndex ?? 0, target.direction); };
  function clearTarget() { clearTimers(); activeKey = ''; target = null; shown = false; el.classList.remove('is-visible'); if (audioCtrl?.clearTarget) audioCtrl.clearTarget(); else audioCtrl?.bridge?.clearTarget?.(); }
  function scheduleShow(elTarget, x, y) { const key = keyForTarget(elTarget); if (!key) return; clearTimers(); activeKey = key; target = resolveTarget(elTarget, mountEl); pointer = { x, y }; showTimer = setTimeout(() => { shown = true; applyTarget(); render(); position(el, pointer.x, pointer.y); }, SHOW_DELAY); }
  function scheduleHide() { if (!activeKey) return; if (showTimer) clearTimeout(showTimer); showTimer = 0; if (hideTimer) clearTimeout(hideTimer); hideTimer = setTimeout(clearTarget, HIDE_DELAY); }
  const onOver = (e) => { const elTarget = findTarget(e.target, mountEl); if (!elTarget) return; const key = keyForTarget(elTarget); if (key === activeKey && (shown || showTimer)) { if (hideTimer) clearTimeout(hideTimer); hideTimer = 0; return; } scheduleShow(elTarget, e.clientX || 0, e.clientY || 0); };
  const onOut = (e) => { const current = findTarget(e.target, mountEl); if (!current || keyForTarget(current) !== activeKey) return; const related = findTarget(e.relatedTarget, mountEl); if (related && keyForTarget(related) === activeKey) return; scheduleHide(); };
  const onMove = (e) => { pointer = { x: e.clientX || 0, y: e.clientY || 0 }; if (shown) position(el, pointer.x, pointer.y); };
  mountEl.addEventListener('pointerover', onOver); mountEl.addEventListener('pointerout', onOut); mountEl.addEventListener('pointermove', onMove); mountEl.addEventListener('pointerleave', scheduleHide);
  const unsubscribe = audioCtrl?.onTelemetry?.(render) ?? null;
  return { clearTarget, render, destroy() { clearTarget(); unsubscribe?.(); mountEl.removeEventListener('pointerover', onOver); mountEl.removeEventListener('pointerout', onOut); mountEl.removeEventListener('pointermove', onMove); mountEl.removeEventListener('pointerleave', scheduleHide); el.remove(); } };
}
