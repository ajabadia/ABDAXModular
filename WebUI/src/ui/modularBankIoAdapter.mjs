/**
 * @file modularBankIoAdapter.mjs
 * @brief Operaciones I/O, lectura .abdmodbank/.abdbank, exportacion .abdmod y CRUD para ABDModular.
 */

import { base64ToBytes, buildClassifiedFolder, bytesToBase64, parseAbdbankBytes, writeZipStoreEntries } from '@abdsynths/bank-manager-workspace';
import { createBank, parseBank, serializeBank, upsertBankPatch } from '../io/bankFormat.mjs';
import { serializeAbdmod } from '../io/patchSerializer.mjs';
import { isRackPortable } from './bankModalHelpers.mjs';

const enc = new TextEncoder();
const dec = new TextDecoder();
export const MODULAR_SLOT_LIMIT = 128;

export const MODULAR_BUILT_IN_BANKS = [
  { id: 'factory_essentials', name: 'Factory Essentials', fixtureUrl: './specs/fixtures/factory_essentials.abdmodbank', tags: ['factory', 'essentials'] },
  { id: 'ksoloti_portable_showcase', name: 'Ksoloti Portable Showcase', fixtureUrl: './specs/fixtures/ksoloti_portable_showcase.abdmodbank', tags: ['factory', 'axoloti', 'portable'] },
  { id: 'mutable_showcase', name: 'Mutable Showcase', fixtureUrl: './specs/fixtures/mutable_showcase.abdmodbank', tags: ['factory', 'mutable'] },
  { id: 'mutable_wave29_30_showcase', name: 'Mutable Wave 29-30 Showcase', fixtureUrl: './specs/fixtures/mutable_wave29_30_showcase.abdmodbank', tags: ['factory', 'mutable', 'wave29-30'] },
];

const safeSlug = (name, fb = 'modular-bank') => String(name || fb).replace(/[^a-zA-Z0-9_-]/g, '_');

function triggerBrowserDownload(blob, fileName) {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: fileName });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function mapModularPatchRow(p, i) {
  return {
    index: i, slotLabel: String(i + 1).padStart(3, '0'),
    name: p?.name || p?.patch?.metadata?.name || `Patch ${i + 1}`,
    category: p?.category || p?.patch?.metadata?.category || '',
    tags: Array.isArray(p?.tags) ? p.tags : [],
    isFavorite: Boolean(p?.isFavorite ?? p?.favorite), isPro: p?.axolotiPortable === false, patchData: p,
  };
}

export function buildModularAbdbankZip({ bankName, author = 'ABDSynths', description = '', origin = 'user', tags = [], patches = [] }) {
  const manifest = {
    schemaVersion: 2, bankName, modelId: 'abd-modular', brand: 'ABDSynths', modelName: 'ABDModular', kind: 'Banks',
    origin, author, description, presetFormat: 'native', tags: Array.isArray(tags) ? tags : [], updatedAt: new Date().toISOString(),
  };
  return writeZipStoreEntries(new Map([
    ['manifest.json', enc.encode(JSON.stringify(manifest, null, 2))],
    ['patches/bank.json', enc.encode(JSON.stringify(patches))],
  ]));
}

export async function readModularBankPatches(driver, bank, fetchImpl = globalThis.fetch) {
  if (bank?.isBuiltIn && bank.fixtureUrl) {
    if (typeof fetchImpl !== 'function') return [];
    const res = await fetchImpl(bank.fixtureUrl);
    if (!res?.ok) throw new Error(`Bank fixture unavailable (${res?.status ?? 'error'})`);
    return (parseBank(await res.text()).patches || []).map(mapModularPatchRow);
  }
  if (bank?.relPath && /\.abdbank$/i.test(bank.relPath)) {
    const res = await driver.readFile(bank.relPath, 'base64');
    if (!res?.ok) return [];
    const parsed = parseAbdbankBytes(base64ToBytes(res.content), bank.name);
    const bytes = parsed?.entries?.get('patches/bank.json');
    const arr = bytes ? JSON.parse(dec.decode(bytes)) : (parsed?.manifest?.patches || []);
    return (Array.isArray(arr) ? arr : []).map(mapModularPatchRow);
  }
  if (bank?.relPath && /\.(abdmodbank|json)$/i.test(bank.relPath)) {
    const res = await driver.readFile(bank.relPath, 'utf8');
    if (!res?.ok) return [];
    try { return (parseBank(res.content).patches || []).map(mapModularPatchRow); }
    catch { const raw = JSON.parse(res.content); return (Array.isArray(raw?.patches) ? raw.patches : []).map(mapModularPatchRow); }
  }
  return [];
}

export function exportModularBank({ bank, presets, setStatus }) {
  const slug = safeSlug(bank?.name, 'modular-bank');
  const patches = (presets || []).map((p, i) => ({
    ...(p?.patchData || {}), id: p?.patchData?.id || safeSlug(p?.name, `patch_${i + 1}`).toLowerCase(),
    name: p?.name || `Patch ${i + 1}`, category: p?.category || '', favorite: Boolean(p?.isFavorite), isFavorite: Boolean(p?.isFavorite),
  }));
  const zip = buildModularAbdbankZip({ bankName: bank?.name || slug, author: bank?.author || 'ABDSynths', description: bank?.description || '', origin: bank?.origin || 'user', tags: bank?.tags || [], patches });
  triggerBrowserDownload(new Blob([zip], { type: 'application/zip' }), `${slug}.abdbank`);
  setStatus?.(`Exported ${slug}.abdbank`);
}

export function exportModularPreset({ preset, slotIdx, setStatus }) {
  const num = String((Number(slotIdx) || 0) + 1).padStart(3, '0');
  const slug = `${num}_${safeSlug(preset?.name, 'patch')}`;
  const patchObj = preset?.patchData?.patch || preset?.patchData || {};
  triggerBrowserDownload(new Blob([JSON.stringify(patchObj, null, 2)], { type: 'application/json' }), `${slug}.abdmod`);
  setStatus?.(`Exported ${slug}.abdmod`);
}

async function rewriteUserBank({ bank, driver, mutate, refresh, setStatus, msg }) {
  if (!bank || bank.isBuiltIn || !/\.(abdbank|abdmodbank)$/i.test(bank.relPath || '')) {
    setStatus?.('Only editable user banks (.abdbank / .abdmodbank) can be modified');
    return false;
  }
  if (/\.abdmodbank$/i.test(bank.relPath)) {
    const res = await driver.readFile(bank.relPath, 'utf8');
    if (!res?.ok) return false;
    const modBank = parseBank(res.content);
    const list = (modBank.patches || []).map((x) => ({ ...x, isFavorite: Boolean(x.favorite) }));
    mutate(list);
    modBank.patches = list;
    modBank.metadata = { ...(modBank.metadata || {}), modifiedAt: new Date().toISOString() };
    await driver.writeFileAtomic(bank.relPath, serializeBank(modBank), 'utf8');
  } else {
    const res = await driver.readFile(bank.relPath, 'base64');
    if (!res?.ok) return false;
    const parsed = parseAbdbankBytes(base64ToBytes(res.content), bank.name);
    const bytes = parsed?.entries?.get('patches/bank.json');
    const arr = bytes ? JSON.parse(dec.decode(bytes)) : [];
    mutate(arr);
    const entries = parsed?.entries instanceof Map ? new Map(parsed.entries) : new Map();
    entries.set('patches/bank.json', enc.encode(JSON.stringify(arr)));
    await driver.writeFileAtomic(bank.relPath, bytesToBase64(writeZipStoreEntries(entries)), 'base64');
  }
  await refresh?.();
  if (msg) setStatus?.(msg);
  return true;
}

export function updateModularUserPreset({ bank, slotIdx, patchUpdate, driver, refresh, setStatus }) {
  const limit = Number(bank?.slotLimit) || MODULAR_SLOT_LIMIT;
  if (slotIdx < 0 || slotIdx >= limit) { setStatus?.(`Slot ${slotIdx + 1} exceeds bank limit (${limit})`); return false; }
  return rewriteUserBank({
    bank, driver, refresh, setStatus, msg: `Updated slot ${slotIdx + 1}`,
    mutate: (arr) => {
      if (slotIdx >= arr.length) return;
      const cur = arr[slotIdx] || {};
      if (patchUpdate?.pastedPatch) { arr[slotIdx] = { ...patchUpdate.pastedPatch, name: patchUpdate.name || cur.name }; return; }
      const fav = patchUpdate?.isFavorite !== undefined ? Boolean(patchUpdate.isFavorite) : undefined;
      arr[slotIdx] = {
        ...cur,
        ...(patchUpdate?.name !== undefined ? { name: patchUpdate.name } : {}),
        ...(patchUpdate?.category !== undefined ? { category: patchUpdate.category } : {}),
        ...(fav !== undefined ? { favorite: fav, isFavorite: fav } : {}),
      };
    },
  });
}

export function swapModularUserPresets({ bank, fromIdx, toIdx, driver, refresh, setStatus }) {
  return rewriteUserBank({
    bank, driver, refresh, setStatus, msg: `Swapped slot ${fromIdx + 1} <-> ${toIdx + 1}`,
    mutate: (arr) => { const a = arr[fromIdx], b = arr[toIdx]; if (a && b) { arr[fromIdx] = b; arr[toIdx] = a; } },
  });
}

export async function createNewModularBank({ driver, refresh, setStatus, author = 'ABDSynths', initialPatches = [] } = {}) {
  const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
  const bankName = `ABDModular User ${stamp}`;
  const dir = buildClassifiedFolder({ brand: 'ABDSynths', modelName: 'ABDModular', kind: 'Banks', origin: 'User' });
  const zip = buildModularAbdbankZip({ bankName, author, origin: 'user', patches: initialPatches });
  const relPath = `${dir}/abdmodular-user-${stamp}.abdbank`;
  await driver.writeFileAtomic(relPath, bytesToBase64(zip), 'base64');
  await refresh?.();
  setStatus?.(`Created ${bankName}`);
  return relPath;
}

export async function saveCurrentRackToBank({ bank, getRackState, driver, refresh, setStatus }) {
  const rackEl = typeof document !== 'undefined' ? document.getElementById('rack-mount') : null;
  const st = getRackState?.() || (rackEl?.__abdmModules ? { modules: rackEl.__abdmModules, specsById: rackEl.__abdmSpecsById, cables: [], macroMap: {} } : null);
  if (!st?.modules) { setStatus?.('No active rack state to save'); return null; }
  const portable = isRackPortable(st.modules, st.specsById);
  const rawName = String(st.patchMeta?.name || 'Rack Patch');
  const patch = serializeAbdmod({ metadata: { ...(st.patchMeta || {}), name: rawName }, modules: st.modules, cables: st.cables || [], macros: st.macroMap || {} });
  const wrapped = upsertBankPatch(createBank({ patches: [] }), patch, { category: patch.metadata?.category || 'Modular', axolotiPortable: portable }).patches[0];
  if (bank && !bank.isBuiltIn && /\.(abdbank|abdmodbank)$/i.test(bank.relPath || '')) {
    const limit = Number(bank.slotLimit) || MODULAR_SLOT_LIMIT;
    let added = false;
    await rewriteUserBank({
      bank, driver, refresh, setStatus, msg: `Saved "${rawName}" to ${bank.name}`,
      mutate: (arr) => { const idx = arr.findIndex((p) => p?.id === wrapped.id); if (idx >= 0) { arr[idx] = wrapped; added = true; } else if (arr.length < limit) { arr.push(wrapped); added = true; } },
    });
    if (!added) setStatus?.(`Bank "${bank.name}" reached limit (${limit})`);
    return bank.relPath;
  }
  return createNewModularBank({ driver, refresh, setStatus, initialPatches: [wrapped] });
}

export async function deleteModularBank({ bank, driver, refresh, setStatus }) {
  if (!bank || bank.isBuiltIn) { setStatus?.('Factory banks are read-only'); return false; }
  await (driver.deleteItem || driver.deleteFile)?.(bank.relPath);
  await refresh?.();
  setStatus?.(`Deleted ${bank.name}`);
  return true;
}
