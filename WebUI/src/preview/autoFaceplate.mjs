const SKINS = ['inherit', 'moog', 'doepfer', 'industrial'];
const SKIN_TAGS = { inherit: 'INH', moog: 'MOOG', doepfer: 'DOEP', industrial: 'IND' };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const el = (tag, cls, attrs = {}) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    return node;
};

const toNorm = (def, val) => {
    const span = def.max - def.min;
    if (span <= 0) return 0;
    const linear = clamp((val - def.min) / span, 0, 1);
    return def.exponent ? linear ** (1 / def.exponent) : linear;
};

const fromNorm = (def, norm) => {
    const t = clamp(norm, 0, 1);
    const curved = def.exponent ? t ** def.exponent : t;
    let val = def.min + (def.max - def.min) * curved;
    if (def.choices?.length) {
        val = Math.round(val);
    } else if (def.step) {
        val = Math.round((val - def.min) / def.step) * def.step + def.min;
    }
    return clamp(val, def.min, def.max);
};

const formatVal = (def, val) => {
    if (def.choices?.length) {
        const hit = def.choices.find((c) => c.value === Math.round(val));
        if (hit) return hit.label;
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
    readout.textContent = '-06.4 dB';
    box.append(svg, readout);
    return box;
};

const buildKnobControl = (paramId, def, initialVal, onParamChange) => {
    let current = initialVal ?? def.default;
    const ctrl = el('div', 'preview-ctrl');
    const knob = el('div', 'mod-knob', { title: `${def.label}: arrastra verticalmente (doble clic reset)` });
    const marker = el('div', 'mod-knob__marker');
    knob.append(marker);

    const label = el('span', 'preview-ctrl__label');
    label.textContent = def.label;
    const readout = el('span', 'preview-ctrl__value');

    const syncUi = () => {
        const norm = toNorm(def, current);
        marker.style.setProperty('--knob-rotation', `${(-135 + norm * 270).toFixed(1)}deg`);
        readout.textContent = formatVal(def, current);
    };
    syncUi();

    let drag = null;
    knob.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        knob.setPointerCapture(e.pointerId);
        drag = { y: e.clientY, norm: toNorm(def, current) };
    });
    knob.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const scale = e.shiftKey ? 420 : 140;
        const nextNorm = clamp(drag.norm + (drag.y - e.clientY) / scale, 0, 1);
        const nextVal = fromNorm(def, nextNorm);
        if (nextVal !== current) {
            current = nextVal;
            syncUi();
            onParamChange?.(paramId, current);
        }
    });
    knob.addEventListener('pointerup', () => { drag = null; });
    knob.addEventListener('pointercancel', () => { drag = null; });
    knob.addEventListener('dblclick', () => {
        current = def.default;
        syncUi();
        onParamChange?.(paramId, current);
    });

    ctrl.append(knob, label, readout);
    return ctrl;
};

export function renderModuleChassis({ spec, instance, onParamChange, onSkinUpdated }) {
    const hp = spec.metadata.rack.hp;
    const skin = instance.skin ?? spec.metadata.defaultSkin ?? 'inherit';
    const chassis = el('section', 'module-chassis', {
        'data-instance-id': instance.instanceId,
        'data-module-id': spec.id,
        'data-skin': skin,
        style: `--module-hp: ${hp};`,
    });
    if (instance.lockCustomSkin) chassis.setAttribute('data-lock-custom-skin', 'true');

    for (const corner of ['tl', 'tr', 'bl', 'br']) {
        chassis.append(el('span', `mod-screw mod-screw--${corner}`, { 'aria-hidden': 'true' }));
    }

    const header = el('header', 'mod-header');
    const title = el('span', 'mod-header__name', { title: spec.metadata.name });
    title.textContent = spec.metadata.name.replace(/^ABD\s+/, '');

    const meta = el('span', 'mod-header__meta');
    const skinBtn = el('button', 'preview-skin-btn', {
        type: 'button',
        title: 'Clic: cambiar skin del modulo | Shift+Clic: bloquear caratura artesanal',
    });
    const refreshSkinBtn = () => {
        const cur = chassis.getAttribute('data-skin') || 'inherit';
        const locked = chassis.getAttribute('data-lock-custom-skin') === 'true';
        skinBtn.textContent = `${SKIN_TAGS[cur] ?? cur}${locked ? '*' : ''}`;
    };
    refreshSkinBtn();
    skinBtn.addEventListener('click', (e) => {
        if (e.shiftKey) {
            const locked = chassis.getAttribute('data-lock-custom-skin') === 'true';
            if (locked) chassis.removeAttribute('data-lock-custom-skin');
            else chassis.setAttribute('data-lock-custom-skin', 'true');
        } else {
            const cur = chassis.getAttribute('data-skin') || 'inherit';
            const next = SKINS[(SKINS.indexOf(cur) + 1) % SKINS.length];
            chassis.setAttribute('data-skin', next);
        }
        refreshSkinBtn();
        onSkinUpdated?.();
    });

    const hpTag = el('span', 'mod-header__hp');
    hpTag.textContent = `${hp}HP`;
    meta.append(skinBtn, hpTag);
    header.append(title, meta);

    const paramCols = hp <= 6 ? 1 : 2;
    const controls = el('div', 'mod-controls-grid', { style: `--mod-columns: ${paramCols};` });
    if (spec.id === 'vu_scope') controls.append(buildScopeWidget());
    for (const [paramId, def] of Object.entries(spec.params)) {
        controls.append(buildKnobControl(paramId, def, instance.params?.[paramId], onParamChange));
    }

    const jackCols = hp <= 6 ? 2 : hp <= 8 ? 3 : 4;
    const jacksBay = el('div', 'mod-jacks-bay', { style: `--mod-jack-columns: ${jackCols};` });
    for (const port of spec.ports) {
        const portWrap = el('div', 'preview-port');
        const active = instance.activeJacks?.has(`${instance.instanceId}.${port.id}`);
        const jack = el('div', 'mod-jack', {
            'data-jack-id': `${instance.instanceId}.${port.id}`,
            'data-port-type': port.type,
            title: `${port.label} (${port.direction.toUpperCase()} · ${port.type})`,
            style: `--jack-signal-color: var(--sig-${port.type}); --jack-activity: ${active ? '0.92' : '0.25'};`,
        });
        const portLabel = el('span', port.direction === 'out' ? 'mod-port-label mod-port-label--out' : 'mod-port-label');
        portLabel.textContent = port.label;
        portWrap.append(jack, portLabel);
        jacksBay.append(portWrap);
    }

    chassis.append(header, controls, jacksBay);
    return chassis;
}
