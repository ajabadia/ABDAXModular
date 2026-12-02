import { renderModuleChassis } from './autoFaceplate.mjs';
import { renderCables } from './cableOverlay.mjs';

const MODULE_IDS = ['midi_cv', 'vco', 'vcf', 'vca', 'adsr', 'lfo', 'mixer', 'vu_scope', 'audio_out'];

const createEl = (tag, cls, attrs = {}) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
};

const fetchJson = async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} al cargar ${url}`);
    return res.json();
};

const createRow = (modules, specsById, rowWidthHp, activeJacks, onSkinUpdated) => {
    const row = createEl('div', 'rack-row-3u');
    row.append(createEl('div', 'rack-rail-top', { 'aria-hidden': 'true' }));
    let usedHp = 0;

    for (const inst of modules) {
        const spec = specsById.get(inst.moduleId);
        if (!spec) continue;
        usedHp += spec.metadata.rack.hp;
        row.append(renderModuleChassis({
            spec,
            instance: { ...inst, activeJacks },
            onSkinUpdated,
        }));
    }

    const freeHp = rowWidthHp - usedHp;
    if (freeHp > 0) {
        row.append(createEl('div', 'rack-blank-panel', {
            style: `--blank-hp: ${freeHp};`,
            title: `Panel ciego (${freeHp} HP)`,
        }));
    }
    row.append(createEl('div', 'rack-rail-bottom', { 'aria-hidden': 'true' }));
    return row;
};

async function init() {
    const statusEl = document.getElementById('patch-status');
    const mountEl = document.getElementById('rack-mount');
    const skinSelect = document.getElementById('cabinet-skin');
    const uniformBtn = document.getElementById('toggle-uniform');
    const normalledBtn = document.getElementById('toggle-normalled');
    const cablesBtn = document.getElementById('toggle-cables');

    const [patch, ...specs] = await Promise.all([
        fetchJson('/specs/fixtures/classic_mono_bass.abdmod'),
        ...MODULE_IDS.map((id) => fetchJson(`/specs/modules/${id}.module.json`)),
    ]);

    const specsById = new Map(specs.map((s) => [s.id, s]));
    const activeJacks = new Set();
    const portTypesByJackId = new Map();

    for (const inst of patch.rack.modules) {
        const spec = specsById.get(inst.moduleId);
        if (!spec) continue;
        for (const port of spec.ports) {
            portTypesByJackId.set(`${inst.instanceId}.${port.id}`, port.type);
        }
    }
    for (const c of patch.cables) {
        activeJacks.add(`${c.from.instance}.${c.from.port}`);
        activeJacks.add(`${c.to.instance}.${c.to.port}`);
    }

    const state = {
        cabinetSkin: patch.engine?.rackSkin || 'moog',
        uniform: false,
        showNormalled: true,
        cablesHidden: false,
    };

    const cabinet = createEl('div', 'rack-cabinet', {
        'data-cabinet-skin': state.cabinetSkin,
        'data-force-cabinet-skin': 'false',
    });
    const rowsWrap = createEl('div', 'rack-rows');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'preview-cable-svg');

    const redrawCables = () => {
        renderCables(svg, mountEl, patch.cables, portTypesByJackId, { showNormalled: state.showNormalled });
    };

    const demoRow1 = [
        { instanceId: 'demo_lfo', moduleId: 'lfo', skin: 'doepfer', params: {} },
        { instanceId: 'demo_vco_ind', moduleId: 'vco', skin: 'industrial', params: {} },
        { instanceId: 'demo_vcf_lock', moduleId: 'vcf', skin: 'moog', lockCustomSkin: true, params: {} },
    ];

    const rowWidthHp = patch.rack.rowWidthHp || 84;
    rowsWrap.append(
        createRow(patch.rack.modules, specsById, rowWidthHp, activeJacks, redrawCables),
        createRow(demoRow1, specsById, rowWidthHp, activeJacks, redrawCables),
    );
    cabinet.append(createEl('div', 'rack-cheeks', { 'aria-hidden': 'true' }), rowsWrap);
    mountEl.append(cabinet, svg);

    const syncToolbar = () => {
        skinSelect.value = state.cabinetSkin;
        cabinet.setAttribute('data-cabinet-skin', state.cabinetSkin);
        cabinet.setAttribute('data-force-cabinet-skin', String(state.uniform));
        uniformBtn.setAttribute('aria-pressed', String(state.uniform));
        uniformBtn.textContent = state.uniform ? 'Modo: Uniformado' : 'Modo: Mixto';
        normalledBtn.setAttribute('aria-pressed', String(state.showNormalled));
        normalledBtn.textContent = state.showNormalled ? 'Normalled: Visibles' : 'Normalled: Ocultos';
        cablesBtn.setAttribute('aria-pressed', String(!state.cablesHidden));
        mountEl.setAttribute('data-cables-hidden', String(state.cablesHidden));
        requestAnimationFrame(redrawCables);
    };

    skinSelect.addEventListener('change', () => { state.cabinetSkin = skinSelect.value; syncToolbar(); });
    uniformBtn.addEventListener('click', () => { state.uniform = !state.uniform; syncToolbar(); });
    normalledBtn.addEventListener('click', () => { state.showNormalled = !state.showNormalled; syncToolbar(); });
    cablesBtn.addEventListener('click', () => { state.cablesHidden = !state.cablesHidden; syncToolbar(); });
    window.addEventListener('keydown', (e) => {
        if (e.key.toLowerCase() === 'h' && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
            state.cablesHidden = !state.cablesHidden;
            syncToolbar();
        }
    });
    window.addEventListener('resize', redrawCables);
    new ResizeObserver(redrawCables).observe(mountEl);

    statusEl.textContent = `${patch.metadata.name} · 2 filas 3U (${rowWidthHp} HP) · 9 modulos fundadores`;
    syncToolbar();
}

init().catch((err) => {
    const statusEl = document.getElementById('patch-status');
    if (statusEl) statusEl.textContent = `Error: ${err.message}`;
});
