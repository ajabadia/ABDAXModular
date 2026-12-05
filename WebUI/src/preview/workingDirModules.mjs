// Paquetes de usuario de workingDirectory/Modules: el host nativo manda y el endpoint del dev
// server es el fallback. Cada spec se valida antes de entrar en el catalogo; los invalidos se
// descartan con un aviso y los errores de lectura se propagan al servicio de avisos.
import { t } from '../i18n/abdmI18n.mjs';
import { validateModuleSpec } from '../../../scripts/lib/validateModuleSpec.mjs';

export const customModuleThumbs = new Map();
export const customModuleHelp = new Map();

const lastArgs = { workingDirectory: '', specsById: null, onUpdated: null, bridge: null, onNotice: null };
// Ids que aportamos nosotros: un id del catalogo base nunca se pisa, pero recargar si puede
// refrescar los paquetes de usuario ya aceptados.
const userModuleIds = new Set();
let lastDir = '';
let lastCount = -1;

// El handler nativo puede devolver { ok, modules } o la lista ya pelada.
const asModules = (data) => {
    if (Array.isArray(data)) return data;
    if (data?.ok && Array.isArray(data.modules)) return data.modules;
    return null;
};

const reasonOf = (err) => String(err?.message ?? err ?? '').trim() || t('notice.unknownReason');

const loadFromBridge = async (bridge, dir, report) => {
    if (typeof bridge?.loadWorkingDirModules !== 'function') return { modules: null };
    try {
        const data = await bridge.loadWorkingDirModules(dir);
        // Una denegacion explicita se propaga y no se reintenta por HTTP; un handler que ni
        // contesta deja paso al endpoint (WASM y preview web no tienen host nativo).
        if (data && data.ok === false) {
            report({ severity: 'error', message: t('notice.userModulesFailed', { reason: reasonOf(data.error ?? data.reason ?? data.status) }) });
            return { modules: null, denied: true };
        }
        return { modules: asModules(data) };
    } catch (err) {
        report({ severity: 'error', message: t('notice.userModulesFailed', { reason: reasonOf(err) }) });
        return { modules: null };
    }
};

// El endpoint solo existe en scripts/dev_preview_server.mjs. Vite dev y el preview estatico
// contestan el index.html de la SPA, y en Standalone/VST3 no hay servidor: eso es "sin paquetes",
// no un fallo. Un 403 o un error explicito del endpoint si se avisan.
const loadFromServer = async (dir, report) => {
    let res;
    try { res = await fetch(`/__dbg__/working-dir-modules?dir=${encodeURIComponent(dir)}`); }
    catch { return null; }
    if (!res.ok) {
        if (res.status === 404) return null;
        report({ severity: 'error', message: t('notice.userModulesHttp', { status: res.status }) });
        return null;
    }
    const type = res.headers?.get?.('content-type');
    if (type && !/json/i.test(type)) return null;
    try { return asModules(await res.json()); }
    catch { return null; }
};

export async function loadWorkingDirModules({ workingDirectory, specsById, onUpdated, bridge, onNotice } = {}) {
    if (workingDirectory !== undefined) lastArgs.workingDirectory = workingDirectory;
    if (specsById !== undefined) lastArgs.specsById = specsById;
    if (onUpdated !== undefined) lastArgs.onUpdated = onUpdated;
    if (bridge !== undefined) lastArgs.bridge = bridge;
    if (onNotice !== undefined) lastArgs.onNotice = onNotice;
    const { workingDirectory: dir, specsById: specs, onUpdated: updated, bridge: host } = lastArgs;
    if (!dir || !specs) return 0;
    if (dir === lastDir) return lastCount;
    const report = (entry) => lastArgs.onNotice?.(entry);
    // En Standalone/VST3 el host nativo lee el directorio; el dev server es el fallback
    // (y el unico camino en WASM). El directorio solo se memoriza si hay respuesta.
    const fromHost = await loadFromBridge(host, dir, report);
    const modules = fromHost.modules ?? (fromHost.denied ? null : await loadFromServer(dir, report));
    if (!modules) return 0;
    let count = 0;
    for (const item of modules) {
        const spec = item?.spec;
        if (!spec?.id) {
            report({ severity: 'warning', message: t('notice.userModuleSkipped', { file: String(item?.file ?? '?'), reason: t('notice.userModuleNoId') }) });
            continue;
        }
        const errors = validateModuleSpec(spec);
        if (errors.length) {
            report({ severity: 'warning', message: t('notice.userModuleSkipped', { file: `${spec.id}.module.json`, reason: errors[0] }) });
            continue;
        }
        if (specs.has(spec.id) && !userModuleIds.has(spec.id)) {
            report({ severity: 'warning', message: t('notice.userModuleReserved', { id: spec.id, file: `${spec.id}.module.json` }) });
            continue;
        }
        specs.set(spec.id, spec);
        userModuleIds.add(spec.id);
        if (item.thumbDataUrl) customModuleThumbs.set(spec.id, item.thumbDataUrl);
        if (item.help) customModuleHelp.set(spec.id, item.help);
        count++;
    }
    if (count > 0) { updated?.(); report({ severity: 'info', message: t('notice.userModulesLoaded', { n: count }) }); }
    lastDir = dir;
    lastCount = count;
    return count;
}

export function refreshWorkingDirModules() {
    lastDir = '';
    return loadWorkingDirModules();
}
