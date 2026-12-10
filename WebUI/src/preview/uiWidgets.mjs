import { createPortJack } from '@abdsynths/shared/components/PatchCables/index.js';
import { portLabel } from '../i18n/abdmI18n.mjs';

export const el = (tag, cls, attrs = {}) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    return node;
};

const SAFE_CSS_RE = /^(transparent|inherit|currentColor|#[0-9a-fA-F]{3,8}|(?:rgb|hsl)a?\([^;{}()]+\)|var\(--[a-zA-Z0-9_-]+\)|[a-zA-Z]{3,20})$/;
export const safeCssVal = (v) => (typeof v === 'string' && SAFE_CSS_RE.test(v.trim()) ? v.trim() : '');
export const safeFontVal = (v) => (typeof v === 'string' && /^[a-zA-Z0-9 _,'"-]{1,60}$/.test(v.trim()) ? v.trim() : '');

const resolveKnobSize = (ctrl) => {
    const w = ctrl.presentation?.size?.w || 35;
    const v = String(ctrl.presentation?.variant || '');
    return (w >= 50 || v.includes('xl')) ? 'xl' : (w >= 42 || v.includes('lg')) ? 'lg' : (w <= 26 || v.includes('sm')) ? 'sm' : 'md';
};

export function renderWidgetBody(o) {
    const { comp, variant, ctrl, def, label, getCur, setCur, emit, bindCtx, instance, spec, toNorm, fromNorm, formatParamValue, attachVerticalDrag, cycleParam, bindNumericLabelEdit, wrap } = o;
    const st = ctrl.presentation?.style || {};
    if (comp === 'knob') {
        const plate = spec.ui?.plate || {};
        const kStyle = (st.knobStyle && st.knobStyle !== 'default') ? st.knobStyle : (plate.knobStyle && plate.knobStyle !== 'default' ? plate.knobStyle : '');
        const hasTicks = st.ticks !== undefined ? Boolean(st.ticks) : Boolean(plate.ticks);
        const knob = el('div', ['mod-knob', `mod-knob--${resolveKnobSize(ctrl)}`, kStyle ? `mod-knob--${kStyle}` : '', hasTicks ? 'mod-knob--ticks' : ''].filter(Boolean).join(' '));
        const marker = el('div', 'mod-knob__marker'); knob.append(marker);
        if (def) { attachVerticalDrag(knob, def, getCur, setCur, toNorm, fromNorm, emit); bindNumericLabelEdit(wrap, label, getCur, setCur, emit); bindCtx(knob); }
        wrap.append(knob, label);
        return () => marker.style.setProperty('--knob-rotation', `${(-135 + (def ? toNorm(def, getCur()) : 0.5) * 270).toFixed(1)}deg`);
    }
    if (comp === 'slider-v' || comp === 'slider-h') {
        const horiz = comp === 'slider-h';
        const track = el('div', horiz ? 'ui-fader ui-fader--h' : 'ui-fader', { style: horiz ? `width: ${ctrl.presentation?.size?.w || 70}px; height: 20px;` : `height: ${ctrl.presentation?.size?.h || 75}px;` });
        track.append(el('div', 'ui-fader__thumb'));
        if (def) { attachVerticalDrag(track, def, getCur, setCur, toNorm, fromNorm, emit); bindCtx(track); }
        wrap.append(track, label);
        return () => track.firstChild.style.setProperty('--fader-norm', String(def ? toNorm(def, getCur()) : 0.5));
    }
    if (comp === 'switch' || comp === 'button') {
        const btn = el('button', comp === 'switch' ? 'ui-switch' : 'ui-btn', { type: 'button' });
        btn.append(el('span', 'ui-switch__lever'), el('span', 'ui-switch__val'));
        if (def) { btn.addEventListener('click', (e) => { e.stopPropagation(); setCur(cycleParam(def, getCur())); emit(getCur(), 'reset'); }); bindCtx(btn); }
        wrap.append(btn, label);
        return () => {
            const norm = def ? toNorm(def, getCur()) : 0;
            btn.classList.toggle('is-on', norm >= 0.5); btn.style.setProperty('--sw-norm', String(norm));
            btn.lastChild.textContent = def ? formatParamValue(def, getCur()) : (comp === 'button' ? 'TRIG' : 'OFF');
        };
    }
    if (comp === 'led') {
        const sz = variant.includes('8mm') ? '8mm' : variant.includes('3mm') ? '3mm' : '5mm';
        const led = el('div', `ui-led ui-led--${sz}`, ctrl.bindTelemetry ? { 'data-telemetry': ctrl.bindTelemetry } : {});
        wrap.append(led); if (label.textContent) wrap.append(label);
        return () => {
            const lvl = def ? toNorm(def, getCur()) : (ctrl.bindPort && instance.activeJacks?.has(`${instance.instanceId}.${ctrl.bindPort}`) ? 0.95 : 0.15);
            led.classList.toggle('is-active', lvl > 0.05); led.style.setProperty('--led-level', lvl.toFixed(2));
        };
    }
    if (comp === 'display' || comp === 'stepper' || comp === 'select') {
        const mode = variant.includes('7seg') ? '7seg' : 'oled';
        const disp = el('div', `ui-display ui-display--${mode}`, { style: `width: ${ctrl.presentation?.size?.w || 70}px; height: ${ctrl.presentation?.size?.h || 28}px;` });
        const capEl = el('span', 'ui-display__cap'); capEl.textContent = label.textContent || comp.toUpperCase();
        const valEl = el('span', ctrl.bindTelemetry === 'scope' ? 'ui-display__val preview-scope__readout' : 'ui-display__val'); disp.append(capEl, valEl);
        if (def) { disp.classList.add('is-interactive'); disp.addEventListener('click', (e) => { e.stopPropagation(); setCur(cycleParam(def, getCur())); emit(getCur(), 'reset'); }); bindCtx(disp); }
        wrap.append(disp);
        return () => { valEl.textContent = def ? formatParamValue(def, getCur()) : '--'; };
    }
    if (comp === 'scope' || comp === 'terminal') {
        const box = el('div', 'preview-scope ui-scope', { style: `width: ${ctrl.presentation?.size?.w || 110}px; height: ${ctrl.presentation?.size?.h || 55}px;` });
        if (comp === 'scope') {
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 120 44'); svg.setAttribute('class', 'preview-scope__svg');
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('class', 'preview-scope__wave');
            path.setAttribute('d', 'M 2 22 C 16 4, 28 4, 42 22 S 68 40, 82 22 S 106 4, 118 22'); svg.append(path); box.append(svg);
        } else {
            const txt = el('span', 'ui-display__val'); txt.textContent = label.textContent || 'LOG'; box.append(txt);
        }
        wrap.append(box);
    } else if (comp === 'label') {
        const txt = el('span', 'ui-label'); txt.textContent = label.textContent || ctrl.id; wrap.append(txt);
    } else if (comp === 'graphic-fragment') {
        wrap.append(el('div', 'ui-divider', { style: `width: ${ctrl.presentation?.size?.w || 80}px;` }));
    } else if (comp === 'illustration') {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 32 32'); svg.setAttribute('class', 'ui-illustration');
        const poly = document.createElementNS('http://www.w3.org/2000/svg', 'path'); poly.setAttribute('d', 'M 2 16 L 9 6 L 16 26 L 23 8 L 30 16'); svg.append(poly); wrap.append(svg);
    } else if (comp === 'port') {
        const portId = ctrl.bindPort || ctrl.id;
        const port = (spec.ports || []).find((p) => p.id === portId);
        const dir = port?.direction || 'in'; const pType = port?.type || 'audio';
        const active = instance.activeJacks?.has(`${instance.instanceId}.${portId}`);
        const portTitleLabel = portLabel(port?.label || ctrl.label || portId);
        const jack = createPortJack({
            id: `${instance.instanceId}.${portId}`,
            direction: dir,
            signal: pType,
            label: portTitleLabel,
            title: `${portTitleLabel} (${dir.toUpperCase()} - ${pType})`,
            active,
        });
        if (!label.textContent) label.textContent = portLabel(port?.label || portId);
        if (dir === 'out') label.classList.add('mod-port-label--out');
        wrap.append(jack, label);
    }
    return () => {};
}

export function appendTelemetryWidget(moduleId, controls) {
    if (moduleId === 'vu_scope') {
        const box = el('div', 'preview-scope');
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 120 44');
        svg.setAttribute('class', 'preview-scope__svg');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('class', 'preview-scope__wave');
        path.setAttribute('d', 'M 2 22 C 16 4, 28 4, 42 22 S 68 40, 82 22 S 106 4, 118 22');
        svg.append(path);
        box.append(svg);
        controls.append(box);
    } else if (moduleId === 'tuner') {
        const box = el('div', 'preview-scope ui-tuner');
        const note = el('span', 'ui-display__val', { 'data-tuner-note': '1' });
        note.textContent = '--';
        const cents = el('span', 'ui-label', { 'data-tuner-cents': '1' });
        cents.textContent = '0.0 ct';
        box.append(note, cents);
        controls.append(box);
    } else if (moduleId === 'cv_meter') {
        const box = el('div', 'preview-scope ui-cv-meter');
        const volts = el('span', 'ui-display__val', { 'data-cv-volts': '1' });
        volts.textContent = '0.00 V';
        const range = el('span', 'ui-label', { 'data-cv-range': '1' });
        range.textContent = '0.00 Vpp';
        box.append(volts, range);
        controls.append(box);
    } else if (moduleId === 'dual_scope' || moduleId === 'fft_analyzer') {
        const box = el('div', 'preview-scope');
        const canvas = el('canvas', 'preview-scope__canvas', { width: '160', height: '72', 'data-analysis-canvas': moduleId });
        box.append(canvas);
        controls.append(box);
    }
}
