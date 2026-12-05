import { renderUiControls, buildPlateVars, moduleDisplayName } from './uiFaceplate.mjs';
import { paramLabel, portLabel, choiceLabel } from '../i18n/abdmI18n.mjs';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const el = (tag, cls, attrs = {}) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    return node;
};

export const toNorm = (def, val) => {
    const span = def.max - def.min;
    return span <= 0 ? 0 : (def.exponent ? clamp((val - def.min) / span, 0, 1) ** (1 / def.exponent) : clamp((val - def.min) / span, 0, 1));
};

const clampVal = (def, raw) => {
    let val = clamp(raw, def.min, def.max);
    if (def.choices?.length) val = Math.round(val);
    else if (def.step) val = Math.round((val - def.min) / def.step) * def.step + def.min;
    return clamp(val, def.min, def.max);
};

const fromNorm = (def, norm) => {
    const t = clamp(norm, 0, 1);
    const curved = def.exponent ? t ** def.exponent : t;
    return clampVal(def, def.min + (def.max - def.min) * curved);
};

export const formatParamValue = (def, val) => {
    if (def.choices?.length) {
        const hit = def.choices.find((c) => c.value === Math.round(val));
        if (hit) return choiceLabel(hit.label);
    }
    const num = Math.abs(val) >= 100 || (def.step && def.step >= 1) || def.choices?.length
        ? String(Math.round(val))
        : val.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
    return def.units ? `${num} ${def.units}` : num;
};

const buildScopeWidget = () => {
    const box = el('div', 'preview-scope');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 120 44');
    svg.setAttribute('class', 'preview-scope__svg');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('class', 'preview-scope__wave');
    path.setAttribute('d', 'M 2 22 C 16 4, 28 4, 42 22 S 68 40, 82 22 S 106 4, 118 22');
    svg.append(path);
    const readout = el('div', 'preview-scope__readout');
    readout.textContent = '-inf dB';
    box.append(svg, readout);
    return box;
};

const buildKnobControl = (instanceId, paramId, def, initialVal, macroIndex, onParamChange, onParamContextMenu) => {
    let current = initialVal ?? def.default;
    const ctrl = el('div', 'preview-ctrl', { 'data-param-id': `${instanceId}:${paramId}`, ...(macroIndex > 0 ? { 'data-macro-badge': `M${macroIndex}` } : {}) });
    const knob = el('div', 'mod-knob');
    const marker = el('div', 'mod-knob__marker');
    knob.append(marker);

    const label = el('span', 'preview-ctrl__label'); label.textContent = paramLabel(def.label);

    const syncUi = () => {
        const norm = toNorm(def, current);
        marker.style.setProperty('--knob-rotation', `${(-135 + norm * 270).toFixed(1)}deg`);
    };
    syncUi();

    let drag = null;
    knob.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        knob.setPointerCapture(e.pointerId);
        drag = { y: e.clientY, norm: toNorm(def, current) };
        onParamChange?.(paramId, current, { phase: 'start' });
    });
    knob.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const scale = e.shiftKey ? 420 : 140;
        const nextNorm = clamp(drag.norm + (drag.y - e.clientY) / scale, 0, 1);
        const nextVal = fromNorm(def, nextNorm);
        if (nextVal !== current) {
            current = nextVal;
            syncUi();
            onParamChange?.(paramId, current, { phase: 'change' });
        }
    });
    const endDrag = () => {
        if (!drag) return;
        drag = null;
        onParamChange?.(paramId, current, { phase: 'end' });
    };
    knob.addEventListener('pointerup', endDrag);
    knob.addEventListener('pointercancel', endDrag);
    knob.addEventListener('dblclick', () => {
        current = def.default;
        syncUi();
        onParamChange?.(paramId, current, { phase: 'reset' });
    });
    label.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (ctrl.querySelector('.preview-ctrl__input')) return;
        const box = el('input', 'preview-ctrl__input', { type: 'text', value: String(Number(current.toFixed(4))) });
        label.replaceWith(box);
        box.focus(); box.select();
        let done = false;
        const finish = (apply) => {
            if (done) return;
            done = true;
            if (apply) {
                const parsed = Number(box.value.replace(',', '.'));
                if (Number.isFinite(parsed)) { current = clampVal(def, parsed); onParamChange?.(paramId, current, { phase: 'reset' }); }
            }
            box.replaceWith(label);
            syncUi();
        };
        box.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
            else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
        });
        box.addEventListener('blur', () => finish(true));
    });

    ctrl._fromNorm = (n) => fromNorm(def, n); ctrl._syncUi = syncUi;
    ctrl._syncExternal = (v) => { current = v; syncUi(); };
    knob.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); onParamContextMenu?.(paramId, current, e); });
    ctrl.append(knob, label);
    return ctrl;
};

export function renderModuleChassis({ spec, instance, macroByParam, onParamChange, onParamContextMenu, onRemove }) {
    const hp = spec.metadata.rack.hp;
    const skin = instance.skin ?? spec.ui?.skin ?? spec.metadata.defaultSkin ?? 'inherit';
    const plateVars = buildPlateVars(spec.ui?.plate);
    const chassis = el('section', 'module-chassis', {
        'data-instance-id': instance.instanceId, 'data-module-id': spec.id,
        'data-pinned': String(Boolean(instance.targetRow != null || instance.pinned)),
        'data-locked': String(Boolean(instance.locked)),
        'data-skin': skin,
        style: `--module-hp: ${hp};${plateVars ? ` ${plateVars}` : ''}`,
    });
    if (instance.lockCustomSkin) chassis.setAttribute('data-lock-custom-skin', 'true');
    if (spec.ui?.plate?.screwStyle && spec.ui.plate.screwStyle !== 'phillips') chassis.setAttribute('data-screw-style', spec.ui.plate.screwStyle);
    for (const corner of (spec.ui?.plate?.screws === 0 ? [] : spec.ui?.plate?.screws === 2 ? ['tl', 'br'] : ['tl', 'tr', 'bl', 'br'])) chassis.append(el('span', `mod-screw mod-screw--${corner}`, { 'aria-hidden': 'true' }));
    const header = el('header', 'mod-header');
    const title = el('span', 'mod-header__name');
    title.textContent = moduleDisplayName(spec);
    const hpTag = el('span', 'mod-header__hp');
    hpTag.textContent = `${hp}HP`;
    header.append(title);
    if (spec.id === 'midi_out') {
        header.append(el('span', 'preview-midi-led', { title: 'Actividad MIDI saliente', 'aria-label': 'Actividad MIDI saliente' }));
    }
    header.append(hpTag);

    if (typeof onRemove === 'function') {
        const rmBtn = el('button', 'mod-header__remove', { type: 'button', title: 'Quitar modulo', 'aria-label': 'Quitar modulo' });
        rmBtn.textContent = 'x';
        rmBtn.addEventListener('click', (e) => { e.stopPropagation(); onRemove(instance); });
        header.append(rmBtn);
    }

    const hasUi = Boolean(spec.ui?.controls?.length || spec.ui?.layout?.containers?.length);
    const controls = hasUi
        ? el('div', 'ui-faceplate-spacer')
        : el('div', 'mod-controls-grid', { style: `--mod-columns: ${hp <= 6 ? 1 : 2};` });
    if (!hasUi) {
        if (spec.id === 'vu_scope') controls.append(buildScopeWidget());
        for (const [paramId, def] of Object.entries(spec.params)) controls.append(buildKnobControl(instance.instanceId, paramId, def, instance.params?.[paramId], macroByParam?.[paramId] || 0, onParamChange, onParamContextMenu));
    }

    const jackCols = hp <= 6 ? 2 : hp <= 8 ? 3 : 4;
    const jacksBay = el('div', 'mod-jacks-bay', { style: `--mod-jack-columns: ${jackCols};` });
    const customPorts = new Set((spec.ui?.controls || []).filter((c) => c.presentation?.component === 'port' && c.bindPort).map((c) => c.bindPort));
    for (const port of spec.ports) {
        if (customPorts.has(port.id)) continue;
        const portWrap = el('div', 'preview-port');
        const active = instance.activeJacks?.has(`${instance.instanceId}.${port.id}`);
        const jack = el('div', 'mod-jack', {
            'data-jack-id': `${instance.instanceId}.${port.id}`,
            'data-jack-direction': port.direction,
            'data-port-type': port.type,
            title: `${portLabel(port.label)} (${port.direction.toUpperCase()} · ${port.type})`,
            style: `--jack-signal-color: var(--sig-${port.type}); --jack-activity: ${active ? '0.92' : '0.25'};`,
        });
        const portText = el('span', port.direction === 'out' ? 'mod-port-label mod-port-label--out' : 'mod-port-label');
        portText.textContent = portLabel(port.label);
        portWrap.append(jack, portText);
        jacksBay.append(portWrap);
    }

    chassis.append(header, controls);
    if (jacksBay.childElementCount) chassis.append(jacksBay);
    if (hasUi) chassis.append(renderUiControls({ spec, instance, macroByParam, onParamChange, onParamContextMenu, formatParamValue, toNorm, fromNorm, clampVal }));
    return chassis;
}
