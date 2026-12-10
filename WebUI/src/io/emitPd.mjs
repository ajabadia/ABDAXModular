/**
 * Emisor de texto Pure Data (.pd) sin dependencias Node.
 * Los nombres de objeto y los indices de puerto salen de pdTables, compartidas con
 * pdImporter, para que `importPdToAbdmod(emitPd(graph))` recupere modulos y cables.
 */
import { PD_MODE_OBJECTS, PD_UNREPRESENTABLE_IN, pdNameForModule, pdPortIndex } from './pdTables.mjs';

const COLUMNS = 4;
const COL_WIDTH = 190;
const ROW_HEIGHT = 90;
const MARGIN = 30;

// `allowDesktop` autoriza a un modulo desktop_only a emitirse en .pd (lo declara su manifiesto).
const includeInPd = (item) => item.exportStatus !== 'desktop_only' || item.puredata?.allowDesktop;

// El texto del parametro se escribe como argumento del objeto: [expr~ sin($v1) * 0.5].
const textArgs = (mod) => Object.entries(mod.textParams ?? {})
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  .map(([, value]) => String(value ?? '').replace(/[\r\n;]+/g, ' ').replace(/\s+/g, ' ').trim())
  .filter(Boolean)
  .join(' ');

export function emitPd(graph, warnings = []) {
  const modules = [];
  for (const mod of graph.modules.filter(includeInPd)) {
    // El modo elige el objeto Pd (rpole~/rzero~/rzero_rev~): con el nombre canonico el .pd vuelve con otro DSP.
    const modeNames = PD_MODE_OBJECTS[mod.moduleId];
    const puredata = (modeNames ? modeNames[Math.round(Number(mod.params?.mode) || 0)] : null)
      ?? pdNameForModule(mod.moduleId, mod.puredata?.object);
    if (!puredata) {
      warnings.push(`${mod.instanceId} (${mod.moduleId}): sin objeto Pure Data; se omite`);
      continue;
    }
    modules.push({ ...mod, puredata });
  }
  const lines = ['#N canvas 0 0 800 500 12;'];

  modules.forEach((mod, index) => {
    const x = MARGIN + (index % COLUMNS) * COL_WIDTH;
    const y = MARGIN + Math.floor(index / COLUMNS) * ROW_HEIGHT;
    const args = textArgs(mod);
    lines.push(`#X obj ${x} ${y} ${mod.puredata}${args ? ` ${args}` : ''};`);
  });

  const indexOf = new Map(modules.map((mod, index) => [mod.instanceId, index]));
  for (const cable of graph.cables) {
    const sourceIndex = indexOf.get(cable.from.instance);
    const destIndex = indexOf.get(cable.to.instance);
    if (sourceIndex === undefined || destIndex === undefined) continue;
    const source = modules[sourceIndex];
    const dest = modules[destIndex];
    const outlet = pdPortIndex(source.moduleId, 'out', cable.from.port, source.ports);
    const missing = PD_UNREPRESENTABLE_IN[dest.moduleId]?.includes(cable.to.port);
    const inlet = missing ? -1 : pdPortIndex(dest.moduleId, 'in', cable.to.port, dest.ports);
    if (outlet < 0 || inlet < 0) {
      warnings.push(`cable ${cable.id}: Pure Data no representa ${cable.from.port} -> ${cable.to.port}; se omite`);
      continue;
    }
    lines.push(`#X connect ${sourceIndex} ${outlet} ${destIndex} ${inlet};`);
  }

  lines.push('');
  return lines.join('\n');
}
