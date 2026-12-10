import { createUnitRackShell, createPortSocket } from '@abdsynths/shared/components';
import { renderUiControls, buildPlateVars, moduleDisplayName } from './uiFaceplate.mjs';
import { appendTelemetryWidget } from './uiWidgets.mjs';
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

const buildTextControl = (instanceId, paramId, def, initialText, onTextParamChange) => {
    const ctrl = el('div', 'preview-ctrl preview-ctrl--text', { 'data-param-id': `${instanceId}:${paramId}`, style: 'grid-column: 1 / -1; align-items: stretch;' });
    const label = el('span', 'preview-ctrl__label'); label.textContent = paramLabel(def.label);
    const input = el('input', 'preview-ctrl__input preview-ctrl__formula', { type: 'text', value: String(initialText ?? def.default ?? ''), maxlength: def.maxLength ?? 1024, spellcheck: 'false', 'aria-label': paramLabel(def.label), style: 'width: 100%; box-sizing: border-box; font-family: var(--font-mono, monospace); font-size: 10px;' });
    const commit = () => onTextParamChange?.(paramId, input.value);
    input.addEventListener('change', commit); input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); commit(); input.blur(); } });
    input.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    ctrl.append(label, input);
    return ctrl;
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

export function renderModuleChassis({ spec, instance, macroByParam, onParamChange, onParamContextMenu, onTextParamChange, onRemove }) {
    const hp = spec.metadata.rack.hp;
    const skin = instance.skin ?? spec.ui?.skin ?? spec.metadata.defaultSkin ?? 'inherit';
    const plateVars = buildPlateVars(spec.ui?.plate);
    const hasUi = Boolean(spec.ui?.controls?.length || spec.ui?.layout?.containers?.length);
    const headerExtras = spec.id === 'midi_out'
        ? [el('span', 'preview-midi-led', { title: 'Actividad MIDI saliente', 'aria-label': 'Actividad MIDI saliente' })]
        : [];

    const { el: chassis, controls, jacks: jacksBay } = createUnitRackShell({
        instanceId: instance.instanceId,
        moduleId: spec.id,
        title: moduleDisplayName(spec),
        hp,
        skin,
        pinned: Boolean(instance.targetRow != null || instance.pinned),
        locked: Boolean(instance.locked),
        bypassed: Boolean(instance.bypassed),
        lockCustomSkin: Boolean(instance.lockCustomSkin),
        plateVars,
        screws: spec.ui?.plate?.screws ?? 4,
        screwStyle: spec.ui?.plate?.screwStyle || 'phillips',
        headerExtras,
        onRemove: typeof onRemove === 'function' ? () => onRemove(instance) : null,
        customFaceplate: hasUi,
        mountJacks: false,
    });

    if (!hasUi) {
        appendTelemetryWidget(spec.id, controls);
        for (const [paramId, def] of Object.entries(spec.params)) {
            if (def.type === 'text') controls.append(buildTextControl(instance.instanceId, paramId, def, instance.textParams?.[paramId], onTextParamChange));
            else controls.append(buildKnobControl(instance.instanceId, paramId, def, instance.params?.[paramId], macroByParam?.[paramId] || 0, onParamChange, onParamContextMenu));
        }
    }

    const customPorts = new Set((spec.ui?.controls || []).filter((c) => c.presentation?.component === 'port' && c.bindPort).map((c) => c.bindPort));
    for (const port of spec.ports) {
        if (customPorts.has(port.id)) continue;
        const active = instance.activeJacks?.has(`${instance.instanceId}.${port.id}`);
        const lbl = portLabel(port.label);
        const socket = createPortSocket({
            id: `${instance.instanceId}.${port.id}`,
            direction: port.direction,
            signal: port.type,
            label: lbl,
            title: `${lbl} (${port.direction.toUpperCase()} - ${port.type})`,
            active,
        });
        jacksBay.append(socket.el);
    }

    if (jacksBay.childElementCount) chassis.append(jacksBay);
    if (hasUi) chassis.append(renderUiControls({ spec, instance, macroByParam, onParamChange, onParamContextMenu, formatParamValue, toNorm, fromNorm, clampVal }));
    return chassis;
}
