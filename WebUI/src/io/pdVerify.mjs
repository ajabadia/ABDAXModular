// Consistencia de pdTables contra el catalogo real: alias, orden de puertos y overrides de salida.
import { PD_ALIASES, PD_OUT_OVERRIDE, PD_PORTS } from './pdTables.mjs';

const asCatalog = (catalogSpecs) => {
  if (catalogSpecs instanceof Map) return [...catalogSpecs.values()];
  if (Array.isArray(catalogSpecs)) return catalogSpecs;
  return Object.values(catalogSpecs ?? {});
};

const outPortsOf = (spec) => (spec?.ports ?? []).filter((port) => port.direction === 'out').map((port) => port.id);

/** Errores de las tablas Pd; lista vacia si todo resuelve contra `catalogSpecs`. */
export function verifyPdTables(catalogSpecs) {
  const errors = [];
  const byId = new Map(asCatalog(catalogSpecs).map((spec) => [spec.id, spec]));
  const byPdObject = new Map();
  for (const spec of byId.values()) {
    const name = spec?.export?.puredata?.object?.split(' ')[0];
    if (name && !byPdObject.has(name)) byPdObject.set(name, spec);
  }
  for (const [pdName, moduleId] of Object.entries(PD_ALIASES)) {
    if (!byId.has(moduleId)) errors.push(`alias ${pdName}: modulo inexistente ${moduleId}`);
  }
  for (const [moduleId, ports] of Object.entries(PD_PORTS)) {
    const spec = byId.get(moduleId);
    if (!spec) {
      errors.push(`PD_PORTS: modulo inexistente ${moduleId}`);
      continue;
    }
    // La tabla se indexa por posicion: si no coincide con el spec, el cable sale por otro puerto.
    for (const dir of ['in', 'out']) {
      const expected = (spec.ports ?? []).filter((p) => p.direction === dir).map((p) => p.id);
      ports[dir].forEach((portId, index) => {
        if (expected[index] !== portId) errors.push(`PD_PORTS ${moduleId}: ${dir}[${index}] es ${portId}, el spec dice ${expected[index]}`);
      });
    }
  }
  // Los overrides dan el outlet de un objeto Pd concreto (`-~` -> `diff`): si el puerto no existe,
  // el cable se emitiria a un indice inventado y el import lo perderia en silencio.
  for (const [pdName, outlets] of Object.entries(PD_OUT_OVERRIDE)) {
    const spec = byPdObject.get(pdName) ?? byId.get(PD_ALIASES[pdName]);
    if (!spec) {
      errors.push(`PD_OUT_OVERRIDE: objeto sin modulo ${pdName}`);
      continue;
    }
    for (const portId of outlets) {
      if (portId && !outPortsOf(spec).includes(portId)) {
        errors.push(`PD_OUT_OVERRIDE ${pdName}: puerto out inexistente ${portId}`);
      }
    }
  }
  return errors;
}
