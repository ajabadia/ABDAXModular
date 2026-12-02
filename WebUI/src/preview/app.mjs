import { renderModuleChassis } from './autoFaceplate.mjs';
import { reflowRows } from './rackReflow.mjs';
import { PatchCableManager } from '../rack-kit/cables/patchCableManager.mjs';

const MODULE_IDS = ['midi_cv', 'vco', 'vcf', 'vca', 'adsr', 'lfo', 'mixer', 'vu_scope', 'audio_out', 'audio_in', 'clock_sync'];

const el = (tag, cls, attrs = {}) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    return n;
};

const fetchJson = async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} al cargar ${url}`);
    return res.json();
};

async function init() {
    const statusEl = document.getElementById('patch-status');
    const stageEl = document.querySelector('.preview-stage');
    const mountEl = document.getElementById('rack-mount');
    const skinSelect = document.getElementById('cabinet-skin');
    const normalledBtn = document.getElementById('toggle-normalled');
    const cablesBtn = document.getElementById('toggle-cables');

    const [patch, ...specs] = await Promise.all([
        fetchJson('/specs/fixtures/classic_mono_bass.abdmod'),
        ...MODULE_IDS.map((id) => fetchJson(`/specs/modules/${id}.module.json`)),
    ]);

    const specsById = new Map(specs.map((s) => [s.id, s]));
    const activeJacks = new Set();
    const portTypesByJackId = new Map();

    const state = { cabinetSkin: patch.engine?.rackSkin || 'moog', showNormalled: true };

    const cabinet = el('div', 'rack-cabinet', { 'data-cabinet-skin': state.cabinetSkin, 'data-force-cabinet-skin': 'false' });
    const rowsWrap = el('div', 'rack-rows');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'preview-cable-svg');

    const refreshJackLeds = () => {
        activeJacks.clear();
        for (const c of cableManager.cables.values()) {
            if (c.normalled && !cableManager.showNormalled) continue;
            activeJacks.add(c.fromId);
            activeJacks.add(c.toId);
        }
        for (const jack of mountEl.querySelectorAll('[data-jack-id]')) {
            const on = activeJacks.has(jack.getAttribute('data-jack-id'));
            jack.style.setProperty('--jack-activity', on ? '0.92' : '0.25');
        }
    };

    const redrawCables = () => cableManager.render(svg, mountEl);
    const syncToolbar = () => {
        skinSelect.value = state.cabinetSkin;
        cabinet.setAttribute('data-cabinet-skin', state.cabinetSkin);
        normalledBtn.setAttribute('aria-pressed', String(state.showNormalled));
        normalledBtn.textContent = state.showNormalled ? 'Normalled: Visibles' : 'Normalled: Ocultos';
        cablesBtn.setAttribute('aria-pressed', String(!cableManager.cablesHidden));
        mountEl.setAttribute('data-cables-hidden', String(cableManager.cablesHidden));
        refreshJackLeds();
        requestAnimationFrame(redrawCables);
    };

    const cableManager = new PatchCableManager({ svg, rackWrap: mountEl, onStateChange: syncToolbar });

    const allModules = [
        ...patch.rack.modules.map((inst) => ({
            instanceId: inst.instanceId, moduleId: inst.moduleId,
            skin: inst.skin ?? 'inherit', lockCustomSkin: inst.lockCustomSkin ?? false,
            params: inst.params ?? {}, hp: specsById.get(inst.moduleId)?.metadata.rack.hp ?? 8,
            pinned: inst.pinned ?? false,
        })),
        ...([
            ['demo_lfo', 'lfo', 'doepfer', false],
            ['demo_vco_ind', 'vco', 'industrial', false],
            ['demo_vcf_lock', 'vcf', 'moog', true],
        ].map(([iid, mid, skin, lock]) => ({
            instanceId: iid, moduleId: mid, skin, lockCustomSkin: lock,
            params: {}, hp: specsById.get(mid)?.metadata.rack.hp ?? 8, pinned: false,
        }))),
    ];

    for (const inst of allModules) {
        const spec = specsById.get(inst.moduleId);
        if (!spec) continue;
        for (const port of spec.ports) portTypesByJackId.set(`${inst.instanceId}.${port.id}`, port.type);
    }
    cableManager.loadInitialState(patch.cables, portTypesByJackId);

    const buildRows = (availPx) => {
        const rowHp = Math.max(24, Math.floor(availPx / 15));
        const currentRows = reflowRows(allModules, rowHp * 15, 380, 16);
        rowsWrap.replaceChildren();
        for (const rd of currentRows) {
            const row = el('div', 'rack-row-3u');
            row.style.minWidth = `${rowHp * 15}px`;
            row.append(el('div', 'rack-rail-top', { 'aria-hidden': 'true' }));
            row.append(el('div', 'rack-power-bus', { 'aria-hidden': 'true' }));
            for (const inst of rd.instances) {
                const spec = specsById.get(inst.moduleId);
                if (!spec) continue;
                row.append(renderModuleChassis({
                    spec,
                    instance: { ...inst, activeJacks,
                        skin: inst.skin !== 'inherit' ? inst.skin : undefined,
                        lockCustomSkin: inst.lockCustomSkin },
                }));
            }
            row.append(el('div', 'rack-rail-bottom', { 'aria-hidden': 'true' }));
            rowsWrap.append(row);
        }
        cableManager.jackRegistry.refresh(mountEl);
        refreshJackLeds();
        requestAnimationFrame(redrawCables);
    };

    cabinet.append(el('div', 'rack-cheeks', { 'aria-hidden': 'true' }), rowsWrap);
    mountEl.append(cabinet, svg);
    cableManager.attach();

    skinSelect.addEventListener('change', () => { state.cabinetSkin = skinSelect.value; syncToolbar(); });
    normalledBtn.addEventListener('click', () => {
        state.showNormalled = !state.showNormalled;
        cableManager.setShowNormalled(state.showNormalled);
    });
    cablesBtn.addEventListener('click', () => cableManager.toggleCables());

    let rafId = 0;
    const measureAvail = () => Math.max(360, stageEl.clientWidth - 96);
    const onResize = () => {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => buildRows(measureAvail()));
    };
    window.addEventListener('resize', onResize);
    new ResizeObserver(onResize).observe(stageEl);
    buildRows(measureAvail());

    statusEl.textContent = `${patch.metadata.name} · reflow responsive 3U · ${allModules.length} modulos`;
    syncToolbar();
}

init().catch((err) => {
    const se = document.getElementById('patch-status');
    if (se) se.textContent = `Error: ${err.message}`;
});

