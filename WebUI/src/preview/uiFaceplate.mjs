import { el, safeCssVal, safeFontVal, renderWidgetBody } from './uiWidgets.mjs';
import { t, paramLabel, portLabel } from '../i18n/abdmI18n.mjs';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Titulo del chasis: moduleNames.<id> con fallback a spec.metadata.name (sin el prefijo ABD).
export const moduleDisplayName = (spec) => {
    const key = `moduleNames.${spec.id}`;
    const name = t(key);
    return String(name === key ? spec.metadata.name : name).replace(/^ABD\s+/, '');
};

// Repinta los titulos ya montados: el cambio de idioma no reconstruye el rack entero.
export const applyModuleTitles = (root, getSpec) => {
    for (const chassis of root.querySelectorAll('.module-chassis[data-module-id]')) {
        const spec = getSpec?.(chassis.getAttribute('data-module-id'));
        const nameEl = chassis.querySelector('.mod-header__name');
        if (spec && nameEl) nameEl.textContent = moduleDisplayName(spec);
    }
};

// Repinta etiquetas de parametros y puertos ya montados al cambiar de idioma.
export const applySpecLabels = (root, getSpec) => {
    for (const chassis of root.querySelectorAll('.module-chassis[data-module-id]')) {
        const spec = getSpec?.(chassis.getAttribute('data-module-id'));
        if (!spec) continue;
        for (const ctrl of chassis.querySelectorAll('.preview-ctrl[data-param-id]')) {
            const raw = String(ctrl.getAttribute('data-param-id') || '');
            const def = spec.params?.[raw.slice(raw.indexOf(':') + 1)];
            const labelEl = ctrl.querySelector('.preview-ctrl__label');
            if (def && labelEl) labelEl.textContent = paramLabel(def.label);
            if (def) ctrl._syncUi?.();
        }
        // Puertos dibujados como control de caratula: la etiqueta vive en el ctrl, no en .preview-port.
        for (const jack of chassis.querySelectorAll('.ui-ctrl .mod-jack[data-jack-id]')) {
            const jackId = jack.getAttribute('data-jack-id') || '';
            const port = spec.ports?.find((p) => p.id === jackId.slice(jackId.indexOf('.') + 1));
            const labelEl = jack.parentElement?.querySelector('.preview-ctrl__label');
            if (port && labelEl) labelEl.textContent = portLabel(port.label);
        }
        for (const wrap of chassis.querySelectorAll('.preview-port')) {
            const jackId = wrap.querySelector('[data-jack-id]')?.getAttribute('data-jack-id') || '';
            const port = spec.ports?.find((p) => p.id === jackId.slice(jackId.indexOf('.') + 1));
            const labelEl = wrap.querySelector('.mod-port-label');
            if (port && labelEl) labelEl.textContent = portLabel(port.label);
        }
    }
};

const resolveTone = (variant) => {
    const v = String(variant || '').toLowerCase();
    if (v.includes('amber') || v.includes('yellow') || v.includes('cv')) return 'cv';
    if (v.includes('red') || v.includes('trig')) return 'trig';
    if (v.includes('white') || v.includes('gate')) return 'gate';
    return 'audio';
};

const bindNumericLabelEdit = (ctrl, label, getCur, setCur, emit) => {
    label.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (ctrl.querySelector('.preview-ctrl__input')) return;
        const box = el('input', 'preview-ctrl__input', { type: 'text', value: String(Number(getCur().toFixed(4))) });
        label.replaceWith(box); box.focus(); box.select();
        let done = false;
        const finish = (apply) => {
            if (done) return; done = true;
            if (apply) { const p = Number(box.value.replace(',', '.')); if (Number.isFinite(p)) { setCur(p); emit(getCur(), 'reset'); } }
            box.replaceWith(label);
        };
        box.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); finish(true); } else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); } });
        box.addEventListener('blur', () => finish(true));
    });
};

const attachVerticalDrag = (hitEl, def, getCur, setCur, toNorm, fromNorm, emit) => {
    let drag = null;
    hitEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return; e.preventDefault(); hitEl.setPointerCapture(e.pointerId);
        drag = { y: e.clientY, norm: toNorm(def, getCur()) }; emit(getCur(), 'start');
    });
    hitEl.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const nextVal = fromNorm(def, clamp(drag.norm + (drag.y - e.clientY) / (e.shiftKey ? 420 : 140), 0, 1));
        if (nextVal !== getCur()) { setCur(nextVal); emit(getCur(), 'change'); }
    });
    const end = () => { if (!drag) return; drag = null; emit(getCur(), 'end'); };
    hitEl.addEventListener('pointerup', end); hitEl.addEventListener('pointercancel', end);
    hitEl.addEventListener('dblclick', () => { setCur(def.default); emit(getCur(), 'reset'); });
};

const cycleParam = (def, current) => def.choices?.length
    ? def.choices[(def.choices.findIndex((c) => c.value === Math.round(current)) + 1) % def.choices.length].value
    : (current >= (def.min + def.max) * 0.5 ? def.min : def.max);

export function buildPlateVars(plate = {}) {
    const bg = safeCssVal(plate.bg); const ink = safeCssVal(plate.ink);
    const border = safeCssVal(plate.border); const accent = safeCssVal(plate.accent);
    const font = safeFontVal(plate.font);
    return [
        ...(bg ? [`--mod-panel-bg: ${bg}`] : []), ...(ink ? [`--mod-ink: ${ink}`] : []),
        ...(border ? [`--mod-panel-border: ${border}`, `--mod-section-border: ${border}`] : []),
        ...(accent ? [`--mod-accent: ${accent}`] : []), ...(font ? [`--mod-font-label: ${font}`] : []),
    ].join('; ');
}

const buildControlNode = (ctrl, ctx, notifyParam) => {
    const { spec, instance, macroByParam, onParamContextMenu, formatParamValue, toNorm, fromNorm, clampVal } = ctx;
    const comp = ctrl.presentation?.component || 'knob';
    const variant = String(ctrl.presentation?.variant || '');
    const st = ctrl.presentation?.style || {};
    const paramId = ctrl.bind;
    const def = paramId ? spec.params?.[paramId] : null;
    let current = def ? (instance.params?.[paramId] ?? def.default) : 0;
    const labelCls = st.labelPos === 'top' ? ' ui-ctrl--label-top' : st.labelPos === 'hidden' ? ' ui-ctrl--label-hidden' : '';
    const ac = safeCssVal(st.accentColor); const bc = safeCssVal(st.borderColor); const fc = safeCssVal(st.fillColor);
    const styleVars = [`left: ${ctrl.pos.x}px`, `top: ${ctrl.pos.y}px`, ...(ctrl.presentation?.size?.w ? [`width: ${ctrl.presentation.size.w}px`] : []), ...(ac ? [`--ui-ctrl-accent: ${ac}`] : []), ...(bc ? [`--ui-ctrl-border: ${bc}`] : []), ...(fc ? [`--ui-ctrl-fill: ${fc}`] : [])].join('; ');
    const wrap = el('div', `ui-ctrl preview-ctrl${labelCls}`, {
        'data-tone': resolveTone(variant), style: styleVars,
        ...(paramId ? { 'data-param-id': `${instance.instanceId}:${paramId}` } : {}),
        ...(paramId && macroByParam?.[paramId] > 0 ? { 'data-macro-badge': `M${macroByParam[paramId]}` } : {}),
    });
    wrap._paramId = paramId;
    if (def) wrap._fromNorm = (n) => fromNorm(def, n);
    const label = el('span', 'preview-ctrl__label');
    label.textContent = def ? paramLabel(def.label) : ctrl.presentation?.attachments?.[0]?.text || '';
    const emit = (val, phase) => notifyParam(paramId, val, phase, wrap);
    const bindCtx = (node) => def && node.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); onParamContextMenu?.(paramId, current, e); });
    let syncUi = () => {};
    const setCur = (v) => { current = def ? clampVal(def, v) : v; syncUi(); };
    syncUi = renderWidgetBody({ comp, variant, ctrl, def, label, getCur: () => current, setCur, emit, bindCtx, instance, spec, toNorm, fromNorm, formatParamValue, attachVerticalDrag, cycleParam, bindNumericLabelEdit, wrap });
    wrap._syncUi = () => syncUi();
    for (const att of ctrl.presentation?.attachments || []) {
        if (att.text && comp !== 'display' && comp !== 'label') { const sub = el('span', 'ui-attachment'); sub.textContent = att.text; wrap.append(sub); }
    }
    syncUi(); wrap._syncExternal = (v) => setCur(v);
    return wrap;
};

export function renderUiControls(ctx) {
    const plate = ctx.spec.ui?.plate || {};
    const plateVars = buildPlateVars(plate);
    const stage = el('div', 'ui-faceplate-stage', {
        ...(plateVars ? { style: plateVars } : {}),
        ...(plate.texture && plate.texture !== 'none' ? { 'data-texture': plate.texture } : {}),
        ...(plate.rails ? { 'data-rails': 'true' } : {}),
    });
    const nodes = [];
    const notifyParam = (paramId, val, phase, sourceNode) => {
        if (!paramId) return;
        for (const n of nodes) if (n !== sourceNode && n._paramId === paramId) n._syncExternal?.(val);
        ctx.onParamChange?.(paramId, val, { phase });
    };
    for (const c of ctx.spec.ui?.layout?.containers || []) {
        const frame = el('div', 'ui-section', { style: `left: ${c.pos.x}px; top: ${c.pos.y}px; width: ${c.size.w}px; height: ${c.size.h}px;` });
        if (c.label) { const cap = el('span', 'ui-section__label'); cap.textContent = c.label; frame.append(cap); }
        stage.append(frame);
    }
    for (const ctrl of ctx.spec.ui?.controls || []) {
        const node = buildControlNode(ctrl, ctx, notifyParam);
        nodes.push(node); stage.append(node);
    }
    return stage;
}
