/**
 * Resolucion pura de un patch .abdmod hacia un grafo exportable a hardware.
 * Reglas: un cable por entrada (el manual gana al normalizado, docs/09 9.3) y
 * los perfiles de export.profile del manifiesto (docs/09 9.2).
 */
import fs from 'node:fs';
import path from 'node:path';

export function loadCatalog(dir) {
  const catalog = new Map();
  const files = fs.readdirSync(dir).filter((name) => name.endsWith('.module.json')).sort();
  for (const file of files) {
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    catalog.set(manifest.id, manifest);
  }
  return catalog;
}

export const readPatch = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

const asMap = (catalog) => (catalog instanceof Map ? catalog : new Map(Object.entries(catalog)));
const slotOf = ({ instance, port }) => `${instance}:${port}`;
const endpoint = ({ instance, port }) => `${instance}.${port}`;

/** Aplica la regla de entrada unica sobre los cables declarados del patch. */
function pickInputs(patch, instances, warnings) {
  const chosen = new Map();
  const order = [];
  for (const cable of patch.cables ?? []) {
    if (!cable?.from || !cable?.to) {
      warnings.push(`cable ${cable?.id ?? '?'}: sin origen o destino; se omite`);
      continue;
    }
    if (!instances.has(cable.from.instance) || !instances.has(cable.to.instance)) {
      warnings.push(`cable ${cable.id}: apunta a una instancia ausente; se omite`);
      continue;
    }
    const slot = slotOf(cable.to);
    const previous = chosen.get(slot);
    if (!previous) {
      chosen.set(slot, cable);
      order.push(slot);
      continue;
    }
    if (cable.normalled === true) {
      warnings.push(`entrada ${slot}: cable normalizado ${cable.id} sobre una entrada ya ocupada; se omite`);
      continue;
    }
    if (previous.normalled !== true) {
      warnings.push(`entrada ${slot}: dos cables manuales (${previous.id}, ${cable.id}); se conserva ${previous.id}`);
      continue;
    }
    chosen.set(slot, cable);
    warnings.push(`entrada ${slot}: el cable manual ${cable.id} sustituye al normalizado ${previous.id}`);
  }
  return order.map((slot) => {
    const cable = chosen.get(slot);
    return { id: cable.id, from: cable.from, to: cable.to, normalled: cable.normalled === true };
  });
}

/** Sustituye cada modulo visual_thru por cables directos fuente -> destinos. */
function bridgeThru(cables, thruModules, warnings) {
  const announced = new Set();
  let result = cables;
  let changed = true;
  while (changed) {
    changed = false;
    for (const mod of thruModules) {
      const touching = result.filter((c) => c.from.instance === mod.instanceId || c.to.instance === mod.instanceId);
      if (touching.length === 0) continue;
      const incoming = touching.filter((c) => c.to.instance === mod.instanceId && c.to.port === mod.bridge.fromIn);
      const outgoing = touching.filter((c) => c.from.instance === mod.instanceId && c.from.port === mod.bridge.toOut);
      result = result.filter((c) => c.from.instance !== mod.instanceId && c.to.instance !== mod.instanceId);
      for (const input of incoming) {
        for (const output of outgoing) {
          result.push({
            id: `${input.id}~${output.id}`,
            from: input.from,
            to: output.to,
            normalled: false,
            bridged: true,
            via: mod.instanceId,
          });
        }
      }
      if (!announced.has(mod.instanceId)) {
        announced.add(mod.instanceId);
        warnings.push(
          `${mod.instanceId} (${mod.moduleId}): visual_thru puenteado ${mod.bridge.fromIn} -> ${mod.bridge.toOut} ` +
            `(${incoming.length} origen, ${outgoing.length} destino/s)`,
        );
      }
      changed = true;
    }
  }
  return result;
}

/** Elimina cables duplicados entre el mismo par de puertos. */
function dedupe(cables) {
  const seen = new Map();
  for (const cable of cables) {
    const key = `${endpoint(cable.from)}>${endpoint(cable.to)}`;
    if (!seen.has(key)) seen.set(key, cable);
  }
  return [...seen.values()];
}

export function resolveExport({ catalog, patch }) {
  const manifests = asMap(catalog);
  const warnings = [];
  const instances = new Map();
  for (const inst of patch?.rack?.modules ?? []) {
    const manifest = manifests.get(inst.moduleId);
    if (!manifest) {
      warnings.push(`instancia ${inst.instanceId}: "${inst.moduleId}" no esta en el catalogo; se omite`);
      continue;
    }
    instances.set(inst.instanceId, {
      instanceId: inst.instanceId,
      moduleId: inst.moduleId,
      row: inst.row ?? 0,
      hpPos: inst.hpPos ?? 0,
      params: inst.params ?? {},
      ports: manifest.ports ?? [],
      axoloti: manifest.export?.axoloti ?? null,
      puredata: manifest.export?.puredata ?? null,
      profile: manifest.export?.profile ?? 'portable',
      bridge: manifest.export?.bypassBridge ?? null,
    });
  }

  let cables = pickInputs(patch, instances, warnings);
  const modules = [];
  const thru = [];
  let status = 'compatible';
  for (const mod of instances.values()) {
    if (mod.profile === 'visual_thru') {
      if (!mod.bridge) {
        warnings.push(`${mod.instanceId} (${mod.moduleId}): visual_thru sin bypassBridge; se omite`);
        continue;
      }
      thru.push(mod);
      if (status === 'compatible') status = 'visual_bypass';
      continue;
    }
    if (mod.profile === 'visual_tap') {
      warnings.push(`${mod.instanceId} (${mod.moduleId}): visual_tap, solo telemetria; se omite del grafo hardware`);
      continue;
    }
    if (mod.profile === 'desktop_only') {
      status = 'desktop_only';
      warnings.push(`${mod.instanceId} (${mod.moduleId}): desktop_only, no exportable a hardware`);
      modules.push({ ...mod, exportStatus: 'desktop_only' });
      continue;
    }
    modules.push(mod);
  }

  cables = dedupe(bridgeThru(cables, thru, warnings));
  return { status, modules, cables, warnings };
}
